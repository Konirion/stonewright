# Stonewright

*(Working title until 2026-11-28: Adventurescape.)*

A slow idle game with RuneScape-style tiers. This build covers the Bronze, Iron, Steel, Titanium and Cobalt ages: all twelve skills (Mining, Woodcutting, Smithing, Construction, Farming, Fishing, Cooking, Crafting, Herblore, Magic, and Attack and Defence for melee combat in areas 1 to 5); the commission board, Inn, town projects and Roads; a Journal with tier quests, area diaries, research, seasons, town events and secrets; Retirement with Legacy points, heirlooms and masteries; the first three hirelings with chains and the Workshop.

- Design: `docs/ADVENTURESCAPE_DESIGN.md` (source of truth) and `docs/DESIGN_REVIEW.md` (gaps found and the calls v0.0.1 made).
- Rules: `src/core/` is pure TypeScript with no DOM. `formulas.ts` holds every balance number.
- UI: `src/ui/`.
- Sims: `sim/` (run with `python -I`).

## Run

```
npm install
npm run dev      # http://localhost:5173
npm test         # formula tests (checked against sim/sim2.py), rules, and the playthrough and hireling simulations
npm run sim      # plays whole games the way the logs say people play (tests/sim/run.mjs lists the options)
npm run build    # static site in dist/, can be hosted anywhere
```

Saves live in the browser's localStorage. Use Export save to back one up.

## Install on a phone

The site is an installable web app. Open https://konirion.github.io/stonewright/ in Chrome on Android, then tap ⋮ → **Add to Home screen** (or **Install app**). It opens full screen with its own icon and plays offline. It shares its save with the site in Chrome, so nothing needs moving.

On an iPhone or iPad, open the same address in Safari, tap Share → **Add to Home Screen**. It works the same way, except that iOS gives the home-screen app its own storage: use Export save in Safari and Import save in the app to bring a game across.

A service worker (`sw.js`, written by `vite.config.ts` at build time) saves this build's files. Each deploy gets a new cache; the next time the app opens online it fetches the new version and offers a Reload.

## Anonymous stats

`stats/` is a Cloudflare Worker with a D1 database (`stonewright-stats`). The game (`src/ui/stats.ts`) sends a random
device id, the version, hours into the run, total level and milestones: the run log (ages, projects, outposts,
retirements), skill levels 10 to 99, purchases and unlocks (buildings, tools, packs, Storehouse levels, benches,
research, crew, Inn, roads), and account-wide unlocks (achievements, diaries, secrets, masteries, heirlooms). It also
sends a daily snapshot: levels, hours by job, items lost to full stores, knockouts, offline-limit hits, crowns and crew,
with hours worked and rested and goods lost for each trade, and what traders sold, filled and missed.
Saves from before stats send their history on the first ping (marked as time unknown where the save doesn't know). Nothing is sent from `npm run dev`, and players can turn it off in Settings. IP addresses are
not stored and dates are kept to the day.

- `cd stats && npm run report`: players, active in the last day and week, milestones with average hours, each player
  on pace or behind against the sim's targets (tests/hireling-sim.test.ts), what's in the way of their current quest
  (unfinished steps, levels and materials short), and efficiency (time walking, crew resting on full stores,
  commissions delivered and missed, crowns an hour). Snapshots are also kept hourly (`snapshot_hours`).
- Name known players in `stats/players.local.json` (`{ "<id>": "name" }`, git-ignored) and the report labels them.
- `npm run deploy` after changing the Worker. `npm run schema` sets up a new database; `migrate-*.sql` updated the live one.
