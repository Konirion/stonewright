-- 2026-12-02: the backfill flag (schema.sql has it for a new database).
ALTER TABLE events ADD COLUMN bf INTEGER DEFAULT 0;
