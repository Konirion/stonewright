-- `npm run report`: a summary of the stats database.
SELECT COUNT(*) AS players,
  SUM(last_day >= date('now', '-1 day')) AS active_1d,
  SUM(last_day >= date('now', '-7 day')) AS active_7d,
  SUM(first_day >= date('now', '-7 day')) AS new_7d
FROM players;

-- How far each player has got: their furthest run and its hours.
SELECT run, COUNT(*) AS players, ROUND(AVG(hours), 1) AS avg_hours, MAX(hours) AS max_hours FROM players GROUP BY run ORDER BY run;

-- Milestones in first runs (skill levels left out): how many reached each, and hours to get there. Backfilled ones
-- (from saves older than the stats, time unknown) count as players but not in the hours.
SELECT k AS milestone, COUNT(*) AS players, SUM(bf) AS backfilled,
  ROUND(AVG(CASE WHEN bf = 0 THEN hours END), 1) AS avg_hours, ROUND(MIN(CASE WHEN bf = 0 THEN hours END), 1) AS fastest,
  ROUND(AVG(CASE WHEN bf = 0 THEN off END), 1) AS avg_away
FROM events WHERE run = 1 AND k NOT LIKE 'lv:%' GROUP BY k ORDER BY COALESCE(avg_hours, 1e9), players DESC;

-- Versions in use.
SELECT ver, COUNT(*) AS players FROM players GROUP BY ver ORDER BY ver DESC LIMIT 10;
