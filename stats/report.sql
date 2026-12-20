-- `npm run report`: a summary of the stats database.
SELECT COUNT(*) AS players,
  SUM(last_day >= date('now', '-1 day')) AS active_1d,
  SUM(last_day >= date('now', '-7 day')) AS active_7d,
  SUM(first_day >= date('now', '-7 day')) AS new_7d
FROM players;

-- Each player: when they started and were last seen, run, hours, total level, and their latest milestone.
SELECT p.pid, p.first_day, p.last_day, p.ver, p.run, p.hours, p.lv AS total_level,
  (SELECT k FROM events e WHERE e.pid = p.pid AND e.k NOT GLOB '*:*' AND e.k NOT LIKE 'start%' ORDER BY e.bf, e.hours DESC LIMIT 1) AS latest_milestone
FROM players p ORDER BY p.hours DESC;

-- How far each player has got: their furthest run and its hours.
SELECT run, COUNT(*) AS players, ROUND(AVG(hours), 1) AS avg_hours, MAX(hours) AS max_hours FROM players GROUP BY run ORDER BY run;

-- Milestones in first runs (skill levels left out): how many reached each, and hours to get there. Backfilled ones
-- (from saves older than the stats, time unknown) count as players but not in the hours.
SELECT k AS milestone, COUNT(*) AS players, SUM(bf) AS backfilled,
  ROUND(AVG(CASE WHEN bf = 0 THEN hours END), 1) AS avg_hours, ROUND(MIN(CASE WHEN bf = 0 THEN hours END), 1) AS fastest,
  ROUND(AVG(CASE WHEN bf = 0 THEN off END), 1) AS avg_away
FROM events WHERE run = 1 AND k NOT GLOB '*:*' GROUP BY k ORDER BY COALESCE(avg_hours, 1e9), players DESC;

-- Purchases and unlocks in first runs: how many bought each, and when (backfilled ones count, but not in the hours).
SELECT k AS bought, COUNT(*) AS players, SUM(bf) AS backfilled, ROUND(AVG(CASE WHEN bf = 0 THEN hours END), 1) AS avg_hours
FROM events WHERE run = 1 AND k NOT LIKE 'lv:%' AND k GLOB '*:*' GROUP BY k ORDER BY COALESCE(avg_hours, 1e9), players DESC LIMIT 80;

-- Achievements, diaries, secrets, masteries and heirlooms (account-wide): how many players have each.
SELECT k AS unlock, COUNT(*) AS players, ROUND(AVG(CASE WHEN bf = 0 THEN hours END), 1) AS avg_hours
FROM events WHERE run = 0 GROUP BY k ORDER BY players DESC;

-- The latest snapshot per player: where they are, what's going wrong, where the time goes.
SELECT s.pid, s.day, s.run, s.hours,
  json_extract(s.data, '$.lost') AS lost_to_full_stores, json_extract(s.data, '$.kos') AS knockouts,
  json_extract(s.data, '$.crew') AS crew, json_extract(s.data, '$.crewUnpaid') AS unpaid,
  json_extract(s.data, '$.lv') AS levels, json_extract(s.data, '$.job') AS job_hours
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
ORDER BY s.hours DESC LIMIT 50;

-- On pace? First-run milestones against the sim (tests/hireling-sim.test.ts on 2026-12-02, nine scripted runs; the
-- Cobalt quest from the design doc). The sim plays well, so real players are expected to be somewhat slower.
WITH targets(k, label, lo, hi) AS (VALUES
  ('finished-first-forge', 'Bronze done (the smithy)', 8.6, 9.0),
  ('lv:smithing:20', 'Smithing 20', 17.2, 23.4),
  ('finished-down-the-vein', 'Iron done (the blast furnace)', 23.4, 28.1),
  ('lv:mining:20', 'Mining 20', 23.4, 28.1),
  ('lv:woodcutting:20', 'Woodcutting 20', 28.0, 30.8),
  ('crew:2', 'Second hireling', 36.2, 39.8),
  ('finished-coal-and-fire', 'Steel done (the river bridge)', 39.8, 46.4),
  ('lv:smithing:30', 'Smithing 30', 44.6, 48.0),
  ('lv:mining:30', 'Mining 30', 48.0, 55.0),
  ('built-the-market-hall', 'Market hall', 52.7, 71.2),
  ('built-the-bunkhouse', 'Bunkhouse', 55.0, 77.9),
  ('lv:smithing:40', 'Smithing 40', 70.7, 76.7),
  ('lv:mining:40', 'Mining 40', 76.7, 91.5),
  ('finished-out-to-sea', 'Titanium done (the island ferry)', 98.3, 126.7),
  ('crew:3', 'Third hireling', 108.7, 138.5),
  ('finished-into-the-deep', 'Cobalt done (the high pass)', 150.0, 208.0)
)
SELECT p.pid, t.label AS milestone, printf('%.1f-%.1f', t.lo, t.hi) AS sim_hours, CASE WHEN e.bf = 1 THEN NULL ELSE e.hours END AS hours,
  CASE
    WHEN e.k IS NULL THEN CASE WHEN p.hours > t.hi THEN printf('not yet, at %.0f h', p.hours) ELSE 'not yet' END
    WHEN e.bf = 1 THEN 'reached (time unknown)'
    WHEN e.hours < t.lo THEN 'ahead'
    WHEN e.hours <= t.hi THEN 'on pace'
    ELSE printf('behind: %.1fx the sim', e.hours / ((t.lo + t.hi) / 2))
  END AS verdict
FROM players p CROSS JOIN targets t
LEFT JOIN events e ON e.pid = p.pid AND e.run = 1 AND e.k = t.k
WHERE p.run = 1 AND (e.k IS NOT NULL OR p.hours > t.lo)
ORDER BY p.hours DESC, t.lo;

-- What's in the way: the current quest's unfinished steps, and what its project or outpost still needs.
SELECT s.pid, s.hours, s.stuck
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
WHERE s.stuck IS NOT NULL ORDER BY s.hours DESC;

-- Efficiency (counted from v0.0.83 on): share of your time walking, crew time resting because the Storehouse is
-- full, commissions delivered and missed, and crowns an hour over the whole run.
SELECT s.pid, s.hours,
  printf('%.0f%%', 100.0 * COALESCE(json_extract(s.data, '$.job.walking'), 0) / NULLIF((SELECT SUM(value) FROM json_each(s.data, '$.job')), 0)) AS walking,
  printf('%.0f%%', 100.0 * json_extract(s.data, '$.crewRestH') / NULLIF(json_extract(s.data, '$.crewWorkH') + json_extract(s.data, '$.crewRestH') + json_extract(s.data, '$.crewIdleH') + json_extract(s.data, '$.crewUnpaidH'), 0)) AS crew_resting,
  printf('%.0f%%', 100.0 * json_extract(s.data, '$.crewIdleH') / NULLIF(json_extract(s.data, '$.crewWorkH') + json_extract(s.data, '$.crewRestH') + json_extract(s.data, '$.crewIdleH') + json_extract(s.data, '$.crewUnpaidH'), 0)) AS crew_no_job,
  json_extract(s.data, '$.delivered') AS delivered,
  json_extract(s.data, '$.missed') - COALESCE(json_extract(s.data, '$.missedAway'), 0) AS missed_playing, json_extract(s.data, '$.missedAway') AS missed_away,
  -- Of those, the ones you held the goods for (from v0.0.104; blank before): the board turning over doesn't count.
  json_extract(s.data, '$.missedHad') - COALESCE(json_extract(s.data, '$.missedHadAway'), 0) AS could_fill_playing, json_extract(s.data, '$.missedHadAway') AS could_fill_away,
  ROUND(json_extract(s.data, '$.crownsEarned') / NULLIF(s.hours, 0)) AS crowns_an_hour
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
ORDER BY s.hours DESC;

-- Idle time, split (2026-12-03): with no job while playing (worth a look) and with no job during time away (expected:
-- nobody sets a job before bed every night). Time away past the offline limit is left out of the report (2026-12-03):
-- nothing happens in it, and it isn't in the game's hours either. The split starts at v0.0.88, so older idle hours
-- show "not split yet".
SELECT s.pid, s.hours, json_extract(s.data, '$.away') AS away_h,
  json_extract(s.data, '$.job.idle') AS idle_h,
  CASE WHEN json_extract(s.data, '$.jobAway') IS NULL THEN 'not split yet' ELSE ROUND(COALESCE(json_extract(s.data, '$.job.idle'), 0) - COALESCE(json_extract(s.data, '$.jobAway.idle'), 0), 1) END AS idle_playing,
  json_extract(s.data, '$.jobAway.idle') AS idle_away
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
ORDER BY s.hours DESC;

-- Away alerts (2026-12-03): who has the phone notifications on (sent from v0.0.88 on; blank before that).
SELECT s.pid, s.ver, json_extract(s.data, '$.notify') AS alerts_on
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
ORDER BY s.hours DESC;

-- Versions in use.
SELECT ver, COUNT(*) AS players FROM players GROUP BY ver ORDER BY ver DESC LIMIT 10;

-- Crew by trade (from 1.0.14, this run): hours working and resting with nothing to do, and goods that didn't fit.
WITH jobs(j) AS (VALUES ('gather'), ('metal'), ('wood'), ('food'), ('craft'), ('herb'), ('magic'), ('trader'), ('maker'), ('make'), ('single')),
c AS (SELECT s.pid, j AS job, COALESCE(json_extract(s.data, '$.crewJobs.' || j || 'Work'), 0) AS work,
  COALESCE(json_extract(s.data, '$.crewJobs.' || j || 'Rest'), 0) AS rest, COALESCE(json_extract(s.data, '$.crewJobs.' || j || 'Lost'), 0) AS lost
  FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day CROSS JOIN jobs)
SELECT pid, job, work AS hours_working, rest AS hours_resting, printf('%.0f%%', 100.0 * rest / (work + rest)) AS resting, lost
FROM c WHERE work + rest > 0 ORDER BY pid, work + rest DESC;

-- Traders (from 1.0.23; orders and sale_crowns count from the start of the run): what they brought in, and orders you had the goods for that came down while you were away.
SELECT s.pid, json_extract(s.data, '$.crewJobs.traderWork') AS hours, json_extract(s.data, '$.trader.turns') AS turns,
  json_extract(s.data, '$.trader.orders') AS orders, json_extract(s.data, '$.trader.orderCrowns') AS order_crowns,
  json_extract(s.data, '$.trader.outposts') AS outpost_orders, json_extract(s.data, '$.trader.outpostCrowns') AS outpost_crowns,
  json_extract(s.data, '$.trader.loads') AS loads_sold, json_extract(s.data, '$.trader.goods') AS goods_sold, json_extract(s.data, '$.trader.saleCrowns') AS sale_crowns,
  json_extract(s.data, '$.trader.missKind') AS miss_not_ticked, json_extract(s.data, '$.trader.missSpecial') AS miss_special,
  json_extract(s.data, '$.trader.missHeld') AS miss_held, json_extract(s.data, '$.trader.missPurse') AS miss_purse_full, json_extract(s.data, '$.trader.missLate') AS miss_too_late
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
WHERE json_extract(s.data, '$.trader') IS NOT NULL ORDER BY s.hours DESC;
