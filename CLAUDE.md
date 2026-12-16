# Stonewright

The game is called **Stonewright** (renamed from Adventurescape on 2026-11-28). The folder, the design doc's file name and the save key (`adventurescape.save.v1`) keep the old name so links and saves keep working.

A slow, Kittens Game-style idle game with RuneScape-style tiers. Ironman: nothing is traded or sold.

## Source of truth

`docs/ADVENTURESCAPE_DESIGN.md` is the full design document, exported from the live doc (https://claude.ai/artifact/84BG27mFHHxzbVur6fPTd5). Read it before building anything. When code and the doc disagree, ask which is right, then fix the other.

## Status

v0.0.1 exists: a Vite + TypeScript browser build of the Bronze age (see README.md and docs/DESIGN_REVIEW.md for the decisions it made). The Python files in `sim/` are the balance simulations that produced the doc's numbers:

- `sim2.py` has the core XP curve and hours-to-level model (`cost(L) = 150 * 1.075**(L-1)`, action time `base * 1.2**(tier-1)`).
- `sim3.py` to `sim6.py` cover smithing costs, hauling efficiency, bonuses and Magic.
- `sim3.py`, `sim4.py` and `sim5.py` use the old bar unit, where recipes needed `2**(rung-1)` times more bars. The doc now puts that multiplier inside the bar (ore, coal and smelting time per bar), so recipes use the same bar counts at every tier. Ore totals and hours are identical either way.

Run sims with `python3 -I`.

## Decisions that are settled

- Twelve skills: Mining, Woodcutting, Fishing, Farming, Smithing, Cooking, Herblore, Construction, Crafting, Magic, plus Attack and Defence for melee combat (added 2026-11-28). Strength, Agility and Leadership are attributes.
- Eight metals on ten rungs (Bronze, Iron, Steel, Titanium, Cobalt, Mithril, Adamantine, Orichalcum). Levels 70 and 90 have no new metal.
- One active job at a time, up to 5 hirelings later at reduced rates. Each hireling has one level from hours worked (half a point of rate per level, soft-capped; added 2026-11-28).
- Four capped raw pools, uncapped crafted goods, offline limit 4 hours.
- Every multiplier is small, additive and "earned". When in doubt, halve it.

## Decisions that are not made

- Tech stack: settled for v0.0.1 as a static Vite + TypeScript web app, rules in `src/core/` (no DOM), tested with vitest against the sims.
- The doc's Open questions section, including how crowns are earned under ironman rules.

## Suggested first milestones

1. Core module: XP curve, levels, action timing, yield bonus. Unit tests that match `sim2.py`.
2. Gathering loop: pack, trip, deposit, capped pools, offline progress.
3. Smelting and Smithing: fractional bars, parts, tools, the first buildings.
4. A minimal Storehouse UI with tabs per skill and x/y caps.

## Working style

- Bump the patch version before every push: `npm version patch --no-git-tag-version`. package.json is the only place it lives; the game shows it in the header.

- Patch notes live in `src/ui/notes.ts`. Add an entry at the top for a release players should hear about; a card offers it once after the update.

- The UI lives in `src/ui/`: `main.ts` (boot, render loop, input), `store.ts` (the game and UI state; change the game with `setState`, the banner with `setBanner`), `helpers.ts`, `reveals.ts`, `skills.ts`, `job.ts`, and one file per tab (`tab-work.ts`, `tab-camp.ts`, `tab-town.ts`, `tab-crew.ts`, `tab-journal.ts`, `tab-store.ts`).
- The rules in `src/core/` (2026-12-16): `engine.ts` has the tick, jobs, gathering, crafting and the crew; `makes.ts` Assign and what's held for it, `makecrops.ts` the plots it borrows for crops, `levels.ts` everything raised level by level (add new levelled upgrades there and in `goals.ts`), `chains.ts` planning what a hireling does next, `farming.ts`, `cooking.ts`, `magic.ts` and `builds.ts` (one-off purchases and upgrades). `engine.ts` passes the split files' exports on, so import from either.
- Look things up with `src/core/lookup.ts` (`findRecipe`, `nodesOf`...), not `RECIPES.find(...)`: the tick runs these thousands of times a second.
- Anything on screen that looks ahead on a copy of the game goes through `src/ui/lookahead.ts`, which spreads the work over frames.
- All player-facing text follows `docs/WRITING_STYLE.md` (plain, concrete, no personified objects or sayings).
- Pace questions: use `npm run sim` (whole games by simulated players, profiles in `tests/sim/profiles.ts`; options at the top of `tests/sim/run.mjs`), not a new script.
- Keep formulas in one place and reference the doc's section names in comments.
- Do not add resource types beyond the doc's list.
- Prefer small, verified steps. Report numbers that differ from the doc.

## Clean up tests and servers (added 2026-12-08)

Leftover test runs piled up to 140 processes and 7 GB of RAM over 10 days. Every session must clean up after itself:

- Always run tests to completion with `npm test` or `npx vitest run ...`. Never start plain `vitest` (watch mode never exits).
- Prefer running tests in the foreground. If a long run (`late-sim`, `hireling-sim`) must go in the background, stop it as soon as you have the result or stop waiting for it. Never leave one running when your turn ends.
- Before ending any turn that ran tests, check nothing is left over. This finds this project's Vitest processes and stops them (PowerShell):

  ```powershell
  Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'node.exe','bash.exe','cmd.exe' -and $_.CommandLine -match 'vitest|tinypool' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  ```

- Dev servers (`vite`, `vite preview`): reuse one that is already running on the port instead of starting another. Stop any server you started once you're done with it, unless the user asks you to keep it running.
