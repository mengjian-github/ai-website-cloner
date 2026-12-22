-- Production visits arrive at POST /api/_site/events (owner-accounts.md "Events"):
-- one row per page_view, with the entrance marker on the visit's first landing
-- and the build's site_version_id, so the reader can count entrances per version.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS shipsite_events_page_view ON shipsite_events(name, occurred_at);
CREATE INDEX IF NOT EXISTS shipsite_events_path_time ON shipsite_events(path, occurred_at);
