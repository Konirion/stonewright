-- 2026-12-02: daily snapshots (schema.sql has it for a new database).
CREATE TABLE IF NOT EXISTS snapshots (
  pid TEXT, day TEXT, run INTEGER, hours REAL, ver TEXT, data TEXT,
  PRIMARY KEY (pid, day)
);
