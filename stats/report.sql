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
  json_extract(s.data, '$.capHits') AS offline_cap_hits, json_extract(s.data, '$.capLostH') AS hours_past_cap,
  json_extract(s.data, '$.crew') AS crew, json_extract(s.data, '$.crewUnpaid') AS unpaid,
  json_extract(s.data, '$.lv') AS levels, json_extract(s.data, '$.job') AS job_hours
FROM snapshots s JOIN (SELECT pid, MAX(day) AS day FROM snapshots GROUP BY pid) l ON l.pid = s.pid AND l.day = s.day
ORDER BY s.hours DESC LIMIT 50;

-- Versions in use.
SELECT ver, COUNT(*) AS players FROM players GROUP BY ver ORDER BY ver DESC LIMIT 10;
