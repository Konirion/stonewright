-- Stonewright stats (2026-12-02). One row per device id, one row per milestone per run.
CREATE TABLE IF NOT EXISTS players (
  pid TEXT PRIMARY KEY,   -- random id made on the device
  first_day TEXT,         -- UTC date of the first ping
  last_day TEXT,          -- UTC date of the latest ping
  ver TEXT,               -- game version at the latest ping
  run INTEGER,            -- 1 for the first run, 2 after one retirement, ...
  hours REAL,             -- hours into the current run (offline time included)
  lv INTEGER,             -- total level
  pings INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  pid TEXT, run INTEGER,
  k TEXT,                 -- milestone key, e.g. finished-the-iron-age, built-the-river-bridge, lv:mining:30
  hours REAL, off REAL,   -- hours into the run when it happened, and how many of them were away
  lv INTEGER, ver TEXT, day TEXT,
  bf INTEGER DEFAULT 0,   -- 1: backfilled from an existing save, time unknown (hours is 0)
  PRIMARY KEY (pid, run, k)
);
CREATE INDEX IF NOT EXISTS events_k ON events (k);
-- The latest snapshot each day: skill levels, hours by job, items lost to full stores, knockouts, offline-limit hits,
-- crowns, crew (JSON of plain numbers, from core/stats.ts statSnapshot).
CREATE TABLE IF NOT EXISTS snapshots (
  pid TEXT, day TEXT, run INTEGER, hours REAL, ver TEXT, data TEXT,
  stuck TEXT,             -- JSON list: the current quest's unfinished steps and what its project still needs
  PRIMARY KEY (pid, day)
);
-- The same, kept each hour (UTC "2026-12-02T21"), for XP an hour and how the job mix changes.
CREATE TABLE IF NOT EXISTS snapshot_hours (
  pid TEXT, hour TEXT, run INTEGER, hours REAL, ver TEXT, data TEXT, stuck TEXT,
  PRIMARY KEY (pid, hour)
);
