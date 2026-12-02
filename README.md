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
npm run build    # static site in dist/, can be hosted anywhere
```

Saves live in the browser's localStorage. Use Export save to back one up.

## Install on a phone

The site is an installable web app. Open https://konirion.github.io/stonewright/ in Chrome on Android, then tap ⋮ → **Add to Home screen** (or **Install app**). It opens full screen with its own icon and plays offline. It shares its save with the site in Chrome, so nothing needs moving.

On an iPhone or iPad, open the same address in Safari, tap Share → **Add to Home Screen**. It works the same way, except that iOS gives the home-screen app its own storage: use Export save in Safari and Import save in the app to bring a game across.

A service worker (`sw.js`, written by `vite.config.ts` at build time) saves this build's files. Each deploy gets a new cache; the next time the app opens online it fetches the new version and offers a Reload.

## Anonymous stats

`stats/` is a Cloudflare Worker with a D1 database (`stonewright-stats`). The game (`src/ui/stats.ts`) sends a random
device id, the version, hours into the run, total level and run log milestones (ages, projects, outposts, skill levels
10 to 99, retirements). Nothing is sent from `npm run dev`, and players can turn it off in Settings. IP addresses are
not stored and dates are kept to the day.

- `cd stats && npm run report`: players, active in the last day and week, and milestones with average hours.
- `npm run deploy` after changing the Worker; `npm run schema` is safe to rerun.
