-- 2026-12-02: what's in the way, and the hourly history (schema.sql has both for a new database).
ALTER TABLE snapshots ADD COLUMN stuck TEXT;
CREATE TABLE IF NOT EXISTS snapshot_hours (
  pid TEXT, hour TEXT, run INTEGER, hours REAL, ver TEXT, data TEXT, stuck TEXT,
  PRIMARY KEY (pid, hour)
);
