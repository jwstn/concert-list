import { Effect } from "effect"
import { SqlClient } from "effect/sql"

const ddl = [
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sync_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS spotify_artists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    image_url TEXT,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS artist_sources (
    spotify_artist_id TEXT NOT NULL REFERENCES spotify_artists(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('playlist','liked','followed')),
    source_id TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (spotify_artist_id, kind, source_id)
  )`,
  `CREATE TABLE IF NOT EXISTS unreadable_playlists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner_name TEXT,
    snapshot_id TEXT,
    seen_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS match_candidates (
    spotify_artist_id TEXT NOT NULL REFERENCES spotify_artists(id) ON DELETE CASCADE,
    attraction_id TEXT NOT NULL,
    name TEXT NOT NULL,
    score REAL NOT NULL,
    upcoming_count INTEGER NOT NULL DEFAULT 0,
    sample_event_ids TEXT NOT NULL DEFAULT '[]',
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (spotify_artist_id, attraction_id)
  )`,
  `CREATE TABLE IF NOT EXISTS match_decisions (
    spotify_artist_id TEXT PRIMARY KEY REFERENCES spotify_artists(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('auto','approved','rejected','skipped','unmatched')),
    attraction_id TEXT,
    decided_by TEXT NOT NULL CHECK (decided_by IN ('auto','user')),
    score REAL,
    evidence TEXT NOT NULL DEFAULT '{}',
    decided_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS match_decisions_attraction_idx ON match_decisions(attraction_id)`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    source_event_id TEXT NOT NULL,
    title TEXT NOT NULL,
    start_at TEXT NOT NULL,
    local_date TEXT NOT NULL,
    local_time TEXT,
    timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',
    status TEXT NOT NULL,
    venue_name TEXT NOT NULL,
    venue_city TEXT,
    venue_country TEXT,
    venue_lat REAL,
    venue_lon REAL,
    ticket_url TEXT,
    is_festival INTEGER NOT NULL DEFAULT 0,
    dedupe_key TEXT NOT NULL,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    scan_center_lat REAL,
    scan_center_lon REAL,
    scan_radius_km INTEGER,
    UNIQUE (source, source_event_id)
  )`,
  `CREATE INDEX IF NOT EXISTS events_start_idx ON events(start_at)`,
  `CREATE INDEX IF NOT EXISTS events_dedupe_idx ON events(dedupe_key)`,
  `CREATE INDEX IF NOT EXISTS events_venue_idx ON events(venue_lat, venue_lon)`,
  `CREATE TABLE IF NOT EXISTS event_attractions (
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    attraction_id TEXT NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (event_id, source, attraction_id)
  )`,
  `CREATE INDEX IF NOT EXISTS event_attractions_attraction_idx
    ON event_attractions(source, attraction_id)`,
  `CREATE TABLE IF NOT EXISTS event_sources (
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    source_event_id TEXT NOT NULL,
    PRIMARY KEY (event_id, source, source_event_id)
  )`,
]

export const migration = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  for (const statement of ddl) {
    yield* sql.unsafe(statement)
  }
})
