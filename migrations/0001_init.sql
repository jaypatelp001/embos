-- StitchSync data in Cloudflare D1 (SQLite).
-- entries:  one row per machine shift. `data` is the entry as the app uses it (JSON).
-- settings: one row per part of the settings (operators, salary, rateHistory, staff, attendance).
-- Every write gets a new number from meta.seq, so devices can ask "what changed since N?".
CREATE TABLE entries (
  id         TEXT PRIMARY KEY,
  machine    INTEGER NOT NULL,
  date       TEXT    NOT NULL,
  shift      TEXT    NOT NULL,
  data       TEXT    NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  deleted    INTEGER NOT NULL DEFAULT 0,
  seq        INTEGER NOT NULL,
  updated_at TEXT    NOT NULL,
  updated_by TEXT
);
-- Only one live entry per machine / date / shift.
CREATE UNIQUE INDEX entries_slot ON entries (machine, date, shift) WHERE deleted = 0;
CREATE INDEX entries_seq ON entries (seq);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT    NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  seq        INTEGER NOT NULL,
  updated_at TEXT    NOT NULL,
  updated_by TEXT
);

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
INSERT INTO meta (key, value) VALUES ('seq', 0);
