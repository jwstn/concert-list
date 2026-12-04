# Concert List — Implementation Specification

**Status:** ready for implementation
**Date:** 2026-12-04
**Stack:** Effect v4.2.0 · Effect UI (bundled in `effect`) · TypeScript 7 · Vite 8 · SQLite
**Tracker:** GitHub issues (`jwstn/concert-list`); this spec is the hand-off from the wayfinder map.

---

## 1. Goal

A personal web app that answers one question: **which shows by artists I already listen to are coming up near me?**

It reads the user's Spotify library, builds one deduplicated artist universe, resolves those artists to concert-source identities, finds upcoming shows inside a configurable radius of a configurable home city, and renders one chronological, filterable list.

**Default:** Cologne, 100 km, next 12 months.

**Users:** exactly one — the owner. No accounts, no sharing, no public deployment. The app runs on the owner's machine and is also reachable from their phone on the same LAN.

### Non-goals

- Similar-artist or recommendation discovery.
- Notifications, email, push.
- Ticket purchasing, price tracking, seat maps.
- Multi-user accounts, sharing, permissions.
- Public hosting or deployment.
- Maps, venue pages, artist biographies.
- Mobile native apps.
- JamBase or iCal integration in v1 (documented as future adapters).

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **Library** | The snapshot of the user's Spotify data: owned/collaborative playlists, Liked Songs, followed artists. |
| **Artist** | A Spotify artist in the library, identified by `spotifyArtistId`. |
| **Attraction** | A concert-source (Ticketmaster) artist entity, identified by `attractionId`. |
| **Match** | A decision linking one Spotify artist to one attraction (or to no attraction). |
| **Candidate** | A possible attraction for a Spotify artist, produced by name search. |
| **Show** | A concert event with a venue, start time, and one or more attractions. |
| **Festival** | A show whose title/classification marks it as a festival; may match several of the user's artists. |
| **Home** | The selected city + radius that define "near me". |
| **Scan** | One Ticketmaster area query returning all music events in the home area and horizon. |
| **Refresh** | A user-triggered or TTL-triggered sync of library and/or shows. |

---

## 3. Pinned stack

| Package | Version | Notes |
|---|---|---|
| `effect` | **4.2.0 exact** | Ships `effect/ui`, `effect/ui/html`, `effect/ui/kit`, `effect/ui/testing`. Never install `@effect/ui` snapshots alongside it. |
| `typescript` | `^7.0.2` | `strict`, `exactOptionalPropertyTypes: true` (required by Effect UI). |
| `vite` | `^8.4.1` | `server.host: true`, `strictPort`. |
| `vitest` | `^5.1.2` | |
| `@effect/vitest` | `4.2.0` | |
| `@effect/platform-node` | `4.2.0` | Node HTTP server + filesystem. |
| `@effect/sql-sqlite-node` | `4.2.0` | Uses `effect/sql`; **not** `@effect/sql` from the v3 line. |
| `tsx` | `^4.20.6` | Dev server runner. |
| `concurrently` | `^9.2.1` | Two-process dev script. |
| `happy-dom` | latest | Only if DOM-dependent scene tests need it. |

Commit `pnpm-lock.yaml`. No floating `effect`.

### Scripts

```json
{
  "type": "module",
  "scripts": {
    "dev": "concurrently -k -n web,api \"pnpm dev:web\" \"pnpm dev:api\"",
    "dev:web": "vite --host",
    "dev:api": "tsx watch src/server.ts",
    "build": "tsc --noEmit && vite build",
    "start": "node --experimental-strip-types src/server.ts",
    "test": "vitest --run"
  }
}
```

- Dev: client `5173`, API `3000`, Vite proxies `/api` and `/auth`.
- Prod: `pnpm build`, then `pnpm start` on `3000`; the same process serves `dist/` and the API.
- Do not use `vite preview` as the production story.

---

## 4. Architecture

```
Browser (phone or desktop)
  │  http://<host>:5173 (dev) / :3000 (prod)
  ▼
Vite dev server ──/api, /auth──▶ Node server (:3000)
                                   ├─ Effect HttpApi (JSON)
                                   ├─ /auth/* (Spotify PKCE)
                                   ├─ static dist/ (prod only)
                                   ├─ SQLite (data/concert-list.sqlite)
                                   └─ auth file (data/auth.json, 0600)
                                          │
                                          ├─ Spotify Web API
                                          └─ Ticketmaster Discovery API
```

- **Client-only SPA.** Mount with `BrowserHost.mount`; typed routes via `Route.union`; no SSR, no hydration.
- **One shared contract** in `src/domain/ConcertsApi.ts`, imported by both client and server. The client must never import `src/server/*`.
- **Same-origin API calls.** `HttpApiClient.make(ConcertsApi)` with no `baseUrl`; use relative `/api`.
- **No app auth.** The server holds the Spotify token and serves any LAN client. Only the desktop performs OAuth.
- **Trusted network.** Plain HTTP, bound to `0.0.0.0`. No cookie/session layer.

### File layout

```text
.
├── index.html
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── vite.config.ts
├── .env.example
├── data/                        # created at runtime, git-ignored
│   ├── concert-list.sqlite
│   └── auth.json                # 0600
├── docs/
│   └── runbook.md
├── .scratch/concert-list/
│   ├── spec.md                  # this file
│   └── research/*.md
└── src/
    ├── main.ts                  # BrowserHost.mount
    ├── App.ts                   # shell + Router.subscription
    ├── routes.ts                # Route.union
    ├── styles.css
    ├── domain/
    │   ├── cities.ts            # curated static city list
    │   ├── geohash.ts           # tiny geohash encoder
    │   ├── normalize.ts         # artist name normalization
    │   ├── distance.ts          # haversine
    │   ├── Artist.ts
    │   ├── Show.ts
    │   ├── Match.ts
    │   ├── Settings.ts
    │   ├── Errors.ts
    │   └── ConcertsApi.ts
    ├── server/
    │   ├── server.ts            # Node entry: HttpRouter + auth + static
    │   ├── ApiLive.ts           # HttpApi handlers
    │   ├── auth/
    │   │   ├── SpotifyAuth.ts   # PKCE, tokens, refresh
    │   │   └── routes.ts        # /auth/login, /auth/callback, /auth/status
    │   ├── db/
    │   │   ├── Db.ts            # SqliteClient + migrations
    │   │   └── migrations.ts
    │   ├── spotify/
    │   │   ├── SpotifyClient.ts
    │   │   └── LibrarySync.ts
    │   ├── source/
    │   │   ├── ConcertSource.ts # port
    │   │   └── TicketmasterSource.ts
    │   ├── matching/
    │   │   ├── Matcher.ts
    │   │   └── applyDecision.ts
    │   └── shows/
    │       ├── ShowSync.ts
    │       └── ShowQuery.ts
    ├── concerts/
    │   ├── services/
    │   │   └── ConcertsClient.ts
    │   ├── queries/
    │   │   ├── ListShows.ts
    │   │   ├── LibraryStatus.ts
    │   │   ├── ReviewQueue.ts
    │   │   └── AppSettings.ts
    │   └── components/
    │       ├── ShowRow.ts
    │       ├── DayGroup.ts
    │       ├── FilterBar.ts
    │       ├── StatusBadge.ts
    │       ├── Banner.ts
    │       ├── Timestamps.ts
    │       └── Footer.ts
    └── pages/
        ├── ListPage.ts
        ├── ReviewPage.ts
        └── SettingsPage.ts
```

Dependency direction: `domain ← server` and `domain ← concerts ← pages ← App`. `pages` never import `server`.

---

## 5. Domain model

All schemas live in `src/domain` and use `effect/Schema`.

```ts
export const MatchStatus = Schema.Literal(
  "auto", "approved", "rejected", "skipped", "unmatched"
)
export type MatchStatus = typeof MatchStatus.Type

export const EventStatus = Schema.Literal(
  "onsale", "offsale", "cancelled", "postponed", "rescheduled", "unknown"
)

export class ShowArtist extends Schema.Class<ShowArtist>("ShowArtist")({
  spotifyArtistId: Schema.String,
  name: Schema.String,
}) {}

export class ShowVenue extends Schema.Class<ShowVenue>("ShowVenue")({
  name: Schema.String,
  city: Schema.NullOr(Schema.String),
  country: Schema.NullOr(Schema.String),
  latitude: Schema.NullOr(Schema.Number),
  longitude: Schema.NullOr(Schema.Number),
}) {}

export class Show extends Schema.Class<Show>("Show")({
  id: Schema.String,
  title: Schema.String,
  startAt: Schema.String,          // ISO 8601 with offset
  localDate: Schema.String,        // YYYY-MM-DD, Europe/Berlin
  localTime: Schema.NullOr(Schema.String), // HH:mm
  status: EventStatus,
  isFestival: Schema.Boolean,
  venue: ShowVenue,
  distanceKm: Schema.NullOr(Schema.Number),
  artists: Schema.Array(ShowArtist),
  ticketUrl: Schema.NullOr(Schema.String),
  source: Schema.String,           // "ticketmaster"
}) {}

export class MatchCandidate extends Schema.Class<MatchCandidate>("MatchCandidate")({
  attractionId: Schema.String,
  name: Schema.String,
  score: Schema.Number,
  upcomingCount: Schema.Number,
  sampleShows: Schema.Array(Schema.String), // titles
}) {}

export class ReviewItem extends Schema.Class<ReviewItem>("ReviewItem")({
  spotifyArtistId: Schema.String,
  name: Schema.String,
  sources: Schema.Array(Schema.String),     // "liked" | "followed" | "playlist"
  candidates: Schema.Array(MatchCandidate),
}) {}

export class Settings extends Schema.Class<Settings>("Settings")({
  cityId: Schema.String,
  radiusKm: Schema.Number,
}) {}
```

### Time and timezone

- Store `startAt` as an ISO instant with offset as returned by the source; store `localDate`/`localTime` as the Europe/Berlin values supplied by the source.
- If the source lacks a local time, derive it from `startAt` in `Europe/Berlin`.
- "Today", "end of day", and day headings are computed in `Europe/Berlin`, including DST.
- The UI displays 24-hour times.
- All server timestamps (`library_synced_at`, etc.) are UTC ISO strings; the UI renders relative time ("3h ago").

---

## 6. Database

SQLite at `data/concert-list.sqlite`. Driver: `@effect/sql-sqlite-node`. On startup: `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;`.

### Schema

```sql
CREATE TABLE schema_migrations (
  version    INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
-- rows: home.cityId, home.radiusKm

CREATE TABLE sync_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
-- rows: library.syncedAt, shows.syncedAt, shows.scanCentre,
--       shows.scanRadiusKm, shows.windowFrom, shows.windowTo,
--       shows.rateLimitAvailable, shows.lastError, shows.lastErrorAt,
--       shows.partial

CREATE TABLE spotify_artists (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  image_url       TEXT,
  first_seen_at   TEXT NOT NULL,
  last_seen_at    TEXT NOT NULL
);

CREATE TABLE artist_sources (
  spotify_artist_id TEXT NOT NULL REFERENCES spotify_artists(id) ON DELETE CASCADE,
  kind              TEXT NOT NULL CHECK (kind IN ('playlist','liked','followed')),
  source_id         TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (spotify_artist_id, kind, source_id)
);

CREATE TABLE unreadable_playlists (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  owner_name  TEXT,
  snapshot_id TEXT,
  seen_at     TEXT NOT NULL
);

CREATE TABLE match_candidates (
  spotify_artist_id TEXT NOT NULL REFERENCES spotify_artists(id) ON DELETE CASCADE,
  attraction_id     TEXT NOT NULL,
  name              TEXT NOT NULL,
  score             REAL NOT NULL,
  upcoming_count    INTEGER NOT NULL DEFAULT 0,
  sample_event_ids  TEXT NOT NULL DEFAULT '[]',
  fetched_at        TEXT NOT NULL,
  PRIMARY KEY (spotify_artist_id, attraction_id)
);

CREATE TABLE match_decisions (
  spotify_artist_id TEXT PRIMARY KEY REFERENCES spotify_artists(id) ON DELETE CASCADE,
  status            TEXT NOT NULL CHECK (status IN ('auto','approved','rejected','skipped','unmatched')),
  attraction_id     TEXT,
  decided_by        TEXT NOT NULL CHECK (decided_by IN ('auto','user')),
  score             REAL,
  evidence          TEXT NOT NULL DEFAULT '{}',
  decided_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
CREATE INDEX match_decisions_attraction_idx ON match_decisions(attraction_id);

CREATE TABLE events (
  id                TEXT PRIMARY KEY,             -- sha256(source + ':' + sourceEventId)
  source            TEXT NOT NULL,
  source_event_id   TEXT NOT NULL,
  title             TEXT NOT NULL,
  start_at          TEXT NOT NULL,
  local_date        TEXT NOT NULL,
  local_time        TEXT,
  timezone          TEXT NOT NULL DEFAULT 'Europe/Berlin',
  status            TEXT NOT NULL,
  venue_name        TEXT NOT NULL,
  venue_city        TEXT,
  venue_country     TEXT,
  venue_lat         REAL,
  venue_lon         REAL,
  ticket_url        TEXT,
  is_festival       INTEGER NOT NULL DEFAULT 0,
  dedupe_key        TEXT NOT NULL,
  first_seen_at     TEXT NOT NULL,
  last_seen_at      TEXT NOT NULL,
  scan_center_lat   REAL,
  scan_center_lon   REAL,
  scan_radius_km    INTEGER,
  UNIQUE (source, source_event_id)
);
CREATE INDEX events_start_idx  ON events(start_at);
CREATE INDEX events_dedupe_idx ON events(dedupe_key);
CREATE INDEX events_venue_idx  ON events(venue_lat, venue_lon);

CREATE TABLE event_attractions (
  event_id      TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  source        TEXT NOT NULL,
  attraction_id TEXT NOT NULL,
  name          TEXT NOT NULL,
  PRIMARY KEY (event_id, source, attraction_id)
);
CREATE INDEX event_attractions_attraction_idx
  ON event_attractions(source, attraction_id);

CREATE TABLE event_sources (
  event_id        TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  source          TEXT NOT NULL,
  source_event_id TEXT NOT NULL,
  PRIMARY KEY (event_id, source, source_event_id)
);
```

### Persistence rules

- **Tokens are not in SQLite.** `data/auth.json` (`0600`) holds `{ refreshToken, scope, obtainedAt }`. Access token only in memory.
- **No raw API payloads** are stored. Normalized rows only.
- All multi-row writes run in transactions.
- One in-process writer; a `Semaphore`/single-flight guard prevents concurrent syncs.
- **Migrations** are numbered, forward-only, and applied in order. Back up the DB file before applying.
- **Corruption/outdated schema:** if `PRAGMA integrity_check` fails or a migration throws, rename the DB to `data/concert-list.corrupt-<timestamp>.sqlite`, recreate it, and surface a notice. Never continue on a half-migrated file.
- **Auth file corruption:** rename to `auth.corrupt-<timestamp>.json`, clear the in-memory token, and show "Log in on the desktop".
- **Retention:** delete events whose `start_at` is more than 7 days in the past after a successful sync. Keep artists, matches, settings, and sync state.
- **Reset:** `POST /api/data/reset` deletes the DB and auth file, then returns to onboarding. Confirm in the UI.

---

## 7. HTTP API

Shared contract: `src/domain/ConcertsApi.ts`. All JSON endpoints under `/api`; Effect `HttpApi`.

### Read endpoints

```text
GET /api/shows
  query:
    from?: string            // ISO date, default = start of today Europe/Berlin
    to?: string              // ISO date, default = today + 12 months
    maxDistanceKm?: number   // default = settings.radiusKm
    search?: string          // matches artist, venue, city (case-insensitive)
    includeFestivals?: boolean // default true
    includeCancelled?: boolean // default false
  success: {
    shows: Show[]
    meta: {
      librarySyncedAt: string | null
      showsSyncedAt: string | null
      pendingReviews: number
      unmatchedArtists: number
      hiddenNoVenue: number
      stale: boolean
      partial: boolean
      sourceNote: string
    }
  }

GET /api/status
  success: {
    librarySyncedAt, showsSyncedAt, needsReauth: boolean,
    pendingReviews, unmatchedArtists, unreadablePlaylists: {id,name}[],
    rateLimitAvailable: number | null, stale: boolean, partial: boolean
  }

GET /api/review
  success: { items: ReviewItem[], unmatched: ReviewItem[] }

GET /api/settings
  success: Settings

GET /api/auth/status
  success: { authenticated, needsReauth, expiresAt, scope }
```

### Mutation endpoints

```text
POST /api/library/sync        -> { artists, playlistsRead, playlistsSkipped, syncedAt }
POST /api/shows/refresh       -> { events, added, updated, removed, syncedAt }
                                | 409 refresh already running (single-flight)
POST /api/review/:artistId/approve  body { attractionId } -> MatchDecision
POST /api/review/:artistId/reject   -> MatchDecision
POST /api/review/:artistId/skip     -> MatchDecision
POST /api/review/:artistId/manual   body { attractionId } -> MatchDecision
POST /api/review/:artistId/reset    -> deletes the decision, re-queues
POST /api/review/merge              body { spotifyArtistIds: string[], attractionId } -> MatchDecision[]
PUT  /api/settings             body Settings -> Settings (triggers area refresh)
POST /api/data/reset           -> 204
```

### Auth routes (plain HTTP, not `HttpApi`)

```text
GET /auth/login     -> 302 to Spotify authorize (PKCE, state stored server-side)
GET /auth/callback  -> exchange code, write auth.json, 302 to APP_ORIGIN
GET /auth/logout    -> delete auth.json, 302 to APP_ORIGIN
```

- Redirect URI registered in Spotify: `http://127.0.0.1:3000/auth/callback`.
- `localhost` is invalid. Do not use a LAN IP as the redirect.
- `APP_ORIGIN` controls where the callback lands (dev: `http://127.0.0.1:5173`; prod: `http://<laptop-ip>:3000`).
- No app session/cookie: LAN clients rely on the server-held token.

### Typed errors

`Unauthorized`, `NeedsReauth`, `SourceUnavailable`, `RateLimited(retryAfter)`, `RefreshInProgress`, `InvalidAttraction`, `InvalidSettings`, `LibraryEmpty`, `DatabaseCorrupt`.

---

## 8. Spotify integration

### OAuth (PKCE, no client secret)

- Start: generate 32-byte `state` + 64-char verifier; store server-side with a 10-minute expiry.
- Authorize: `https://accounts.spotify.com/authorize` with `response_type=code`, `client_id`, `redirect_uri`, scope, `state`, `code_challenge_method=S256`, `code_challenge`.
- Exchange: `POST https://accounts.spotify.com/api/token` with `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `code_verifier`.
- Refresh: `grant_type=refresh_token`. Preserve the existing refresh token if the response omits a new one.
- Access token refresh: proactively at ~50 minutes, or on the first 401; single-flight.
- Refresh token hard-expires after 6 months; refreshing does not extend it. If refresh fails with `invalid_grant`, set `needsReauth` and show a desktop re-login banner.
- Scopes exactly: `playlist-read-private playlist-read-collaborative user-library-read user-follow-read`.

### Library sync

1. `GET /me` → user id.
2. `GET /me/playlists?limit=50` → follow `next`. Keep `id`, `name`, `owner.id`, `collaborative`, `snapshot_id`.
3. For each playlist where `owner.id === me` or `collaborative === true`:
   - Skip if `snapshot_id` matches the stored value for that playlist.
   - Page `GET /playlists/{id}/items?limit=50`; extract `item.artists[]` (fall back to `album.artists[]` only if empty).
   - Skip `is_local` items, null items, podcast episodes (`type !== "track"`), and null artist ids.
   - Record `artist_sources(kind='playlist', source_id=<playlistId>)`.
4. `GET /me/tracks?limit=50` → follow `next`; extract `track.artists[]`; record `kind='liked'`.
5. `GET /me/following?type=artist&limit=50` → follow `artists.cursors.after`; record `kind='followed'`.
6. Followed playlists that are neither owned nor collaborative: do **not** request their items. Upsert into `unreadable_playlists`.
7. Upsert artists by `spotifyArtistId`, update `last_seen_at`, and delete sources not seen in this sync (but keep artists that still have another source).
8. Set `library.syncedAt`.
9. Run matching for artists without a decision (see §9).

**Failure handling:** 401 → refresh once → retry once → `NeedsReauth`. 403 on a playlist → record unreadable, continue. 429 → honour `Retry-After`, else exponential backoff with jitter. Never abort the whole sync for one playlist; report partial counts.

### Library notice

The UI shows a dismissible notice when `unreadable_playlists` is non-empty:

> Spotify only exposes tracks of playlists you own or collaborate on. These followed playlists can't be read: {names}. To include them, open Spotify → playlist menu → Create a copy; the copy is owned and will be picked up on the next sync.

---

## 9. Artist matching

### Normalization

`normalizeName(name)`:

1. Unicode NFKD; strip combining marks.
2. Lowercase.
3. Replace `&` with ` and `.
4. Remove punctuation except spaces and hyphens.
5. Collapse whitespace.
6. Strip a leading `the `.
7. Strip a trailing credit tail matching `\b(feat|ft|featuring|with|vs)\b.*$`.
8. Trim.

Variants searched: normalized full name; normalized name without a trailing parenthetical; normalized name with `-`/`.` removed. Maximum 3 variants per artist.

### Candidate generation

1. `GET /discovery/v2/attractions.json?keyword=<variant>&size=20&apikey=…` for each variant; dedupe by attraction id.
2. Keep only candidates whose `classifications[].segment` is `Music` (when classifications exist).
3. Score:
   - exact normalized equality → 1.0
   - one normalized name contains the other → 0.85
   - token-set Jaccard ≥ 0.6 → `0.5 + 0.5 × jaccard`
   - below 0.6 → discard
4. Reject obvious tribute/cover/karaoke names (`/tribute|cover band|karaoke|experience/i`) unless the normalized names are exactly equal.
5. `upcomingCount` = count of local `event_attractions` rows for that attraction inside the current scan window.
6. Store the top 5 by score in `match_candidates` with sample event titles.

### Auto-accept

Accept automatically **only if all** hold:

- exactly one candidate survives filtering;
- its normalized name equals the artist's normalized name;
- `upcomingCount ≥ 1`.

Write `match_decisions` with `status='auto'`, `decided_by='auto'`, `score=1.0`.

Everything else:

- ≥1 candidate but not auto-accepted → status `skipped` is **not** written; the artist appears in the review queue (no decision row, or a `skipped` row from an explicit user skip).
- no candidates → write `status='unmatched'`, `decided_by='auto'` (shown in the unmatched bucket; re-evaluated only on reset or a name change).

### Review actions

- **Approve** `{attractionId}`: require the candidate to exist for that artist. Write `approved`, `decided_by='user'`.
- **Reject**: write `rejected`; permanent until reset.
- **Skip**: write `skipped`; hides from the queue but remains unapproved.
- **Manual**: accept any attraction id, validate via `GET /attractions/{id}.json`; if normalization does not overlap, store `evidence.warning="name-mismatch"` but allow.
- **Merge** `{spotifyArtistIds, attractionId}`: approve each; several artists may point at one attraction.
- **Reset**: delete the row and the artist's candidates; it returns to the queue on the next matching pass.

### Incremental rules

- Resolve artists with no decision row only.
- Never re-run a `rejected` artist automatically.
- If a Spotify artist's name changes, delete the decision (if `decided_by='auto'`) or mark it for review (if user-decided), and re-run matching.
- Do not delete user decisions when the library sync removes and re-adds the artist.

---

## 10. Ticketmaster sync

### Source port

```ts
export interface ConcertSource {
  readonly name: string
  scanArea(input: {
    center: { latitude: number; longitude: number }
    radiusKm: number
    from: string
    to: string
  }): Effect.Effect<readonly SourceEvent[], SourceError>
  findArtistCandidates(name: string): Effect.Effect<readonly SourceCandidate[], SourceError>
}
```

`TicketmasterSource` is the only implementation in v1. `SourceEvent` is normalized; no Ticketmaster types leak past the adapter.

### Area scan

```text
GET https://app.ticketmaster.com/discovery/v2/events.json
  ?apikey=…
  &geoPoint=<geohash>
  &radius=<km>&unit=km
  &classificationName=music
  &startDateTime=<ISO UTC>
  &endDateTime=<ISO UTC>
  &size=200&page=<n>
```

- Encode a 12-character geohash from the home coordinates (`src/domain/geohash.ts`). Do **not** use `latlong` (deprecated) or `marketId` (returns 0 for Germany).
- Window: start of today (Europe/Berlin) → +12 months, converted to UTC.
- Page until `_embedded.events` is absent or `page.number + 1 >= page.totalPages`. Cap at 1,000 items; if `totalElements > 1000`, split the window into calendar months and scan each.
- Throttle to 2 requests/second. Read `Rate-Limit-Available` / `Rate-Limit-Reset`.
- If budget is low, skip the automatic refresh and show the stale banner; a manual refresh still tries.

### Mapping a Ticketmaster event

- `id` → `source_event_id`; `events.id = sha256("ticketmaster:" + id)`.
- `name` → `title`.
- `dates.start.dateTime` (or `localDate`/`localTime` with `dates.timezone`) → `start_at`.
- `dates.start.localDate` → `local_date`; `dates.start.localTime` (HH:mm:ss → HH:mm) → `local_time`.
- `dates.timezone` → `timezone` (default `Europe/Berlin`).
- `dates.status.code` → `status`: map `onsale`/`offsale`/`cancelled`/`postponed`/`rescheduled`; unknown → `unknown`.
- `_embedded.venues[0]` → venue name/city/country/`location.latitude`/`location.longitude`.
- `_embedded.attractions[]` → `event_attractions` (id + name). Include support acts.
- `url` → `ticket_url`; omit if it is an affiliate wrapper without a direct host? Keep as returned.
- `is_festival` = event name matches `/\bfestival\b/i` **or** any classification's genre/subGenre matches `/festival/i`.
- `dedupe_key` = `normalizedVenueName + "|" + local_date + "|" + headlinerAttractionId`, where the headliner is `_embedded.attractions[0]?.id`; if absent, `normalizedTitle`.
- Scan metadata: centre, radius, window, `first_seen_at`/`last_seen_at`.

### Upsert and dedupe

- Upsert by `(source, source_event_id)`.
- If a fuzzy duplicate exists (`dedupe_key` equal), do not delete it: both rows are stored, and the query groups them.
- **Query-time grouping:** group by `dedupe_key`; choose the representative with the most complete venue coordinates and a direct ticket URL; union artists across the group. One row per group.
- Prefer a direct `ticketmaster.*` ticket URL over an affiliate wrapper when both exist.

### Sync result

- Replace the active area snapshot only after a **fully successful** scan. On partial failure, keep the previous events and set `shows.partial=true`.
- Delete events not seen in the successful scan **and** whose start is within the scanned window; keep out-of-window historical rows until retention prunes them.
- Set `shows.syncedAt`.
- Recompute `upcoming_count` for candidates and run matching for undecided artists.

---

## 11. Show query

Inputs: settings home, filters.

1. Start from events whose `start_at` is within `[from, to]` and `local_date >= today` unless `includeCancelled`.
2. Exclude events with `status='cancelled'` unless `includeCancelled`.
3. Join `event_attractions` → `match_decisions` where status is `auto` or `approved`; keep events with at least one matched attraction.
4. Compute `distance_km` = haversine(home, venue). Exclude `> maxDistanceKm` (which is bounded by `settings.radiusKm`). Exclude events with null coordinates and count them.
5. Group by `dedupe_key`; pick representative; union matched Spotify artists (dedupe by Spotify id).
6. Apply `search` against artist names, venue name, city (case-insensitive).
7. Apply `includeFestivals` (hide when false).
8. Sort by `start_at` ascending; null times last.
9. Group into `local_date` buckets in the API response or let the UI group. **UI groups** using `localDate`.
10. Return `meta` (timestamps, counts, stale/partial, source note).

Performance: the expected volume is a few hundred events; no virtualization required. Add `VirtualList` only if the list exceeds ~500 rows.

---

## 12. UI specification

### Routes

```ts
export const AppRoute = Route.union({
  List: Route.make("/"),
  Review: Route.make("/review"),
  Settings: Route.make("/settings"),
  NotFound: Route.make("/*"),
})
```

### App shell

- Header: title "Concerts", nav (`List`, `Review` with pending count badge, `Settings`), primary "Refresh" button.
- Under the header: `Timestamps` ("Library synced 3h ago · Shows updated 20m ago").
- Banners, in priority order:
  1. `NeedsReauth` — "Spotify login expired. Re-authorize on the desktop." Link to `/auth/login`.
  2. Stale cache — "Showing cached shows. Last update failed: {error}." Retry button.
  3. Partial sync — "Some data could not be refreshed."
  4. Pending review — "N artists need review." Link to `/review`.
  5. Unreadable playlists — dismissible notice.
- Footer: "Live data from Ticketmaster; some club shows may be missing." + "N shows could not be located" details toggle.

### List page (`/`)

- Sticky filter bar: distance slider (10 → settings radius, step 10), date range segmented control (3 / 6 / 12 months), search input, `Festivals` toggle, `Cancelled` toggle.
- Day groups with a heading (`Fri 5 Dec`) and rows.
- Row (two lines):
  - line 1: `20:00` · artist name(s) or festival title; status badge.
  - line 2: venue · city · `42 km straight-line` · ticket link (new tab).
- Festival row: title = festival name; line 2 includes the matched artists.
- Empty states:
  - No library: "Log in with Spotify on the desktop." → `/auth/login`.
  - No matches at all: "No shows in your radius yet. {N} artists are unmatched." → `/review`.
  - Filters exclude everything: "No shows match these filters." → reset filters.
- Loading: skeleton rows; keep the previous list visible while refetching (`waiting`).
- Rows are `<a>`/`<button>` with visible focus; day headings are `<h2>`; the review banner has `role="status"`.

### Review page (`/review`)

- Two sections: `Needs review` and `Unmatched`.
- Card: Spotify artist name + source chips; candidate rows with name, score, upcoming count, up to 3 sample show titles; actions `Approve`, `Reject`, `Skip`, `Manual ID`, `Reset`.
- `Manual ID` opens an inline input; validate on submit.
- Merge flow: select multiple Spotify artists → choose one attraction → confirm.
- Bulk: `Approve all exact` (only score 1.0 and one candidate).
- After an action, refresh `ListShows`/`ReviewQueue` and decrement the badge.
- Unmatched section explains why (no candidate / no events in radius) and offers `Manual ID`.

### Settings page (`/settings`)

- City: searchable combobox over `cities.ts`; shows country + state.
- Radius: slider 10–250, step 10.
- Save: `PUT /api/settings`, then trigger an area refresh; keep the old list visible with "Updating area…".
- Auth status: authenticated as …; `Re-authorize` link; `Log out`.
- Data: `Reset local data` with confirmation.
- About: app version, source note, link to runbook.

### Controls

Native `<input type="search">`, `<select>`, and `<input type="range">` for v1. Use kit `Button`, `Input`, `ToastProvider` where they earn their keep. Do not adopt headless `Select`/`Slider`/`Dialog` until native controls prove insufficient.

---

## 13. Configuration

`.env.example`:

```sh
PORT=3000
APP_ORIGIN=http://127.0.0.1:5173
SPOTIFY_CLIENT_ID=
SPOTIFY_REDIRECT_URI=http://127.0.0.1:3000/auth/callback
TICKETMASTER_API_KEY=
DATABASE_PATH=data/concert-list.sqlite
AUTH_PATH=data/auth.json
```

- Use `Effect.Config` with defaults; fail fast on missing Spotify/Ticketmaster credentials.
- Never expose `TICKETMASTER_API_KEY`, Spotify tokens, or `.env` to the client bundle.
- `.gitignore`: `data/`, `.env`, `node_modules`, `dist`.

---

## 14. Failure, quota, and time

- **Spotify 401** → refresh once → retry once → `NeedsReauth` banner.
- **Spotify 403 on playlist** → mark unreadable, continue.
- **Spotify 429** → `Retry-After` else exponential backoff + jitter; max 3 attempts per request.
- **Ticketmaster 429/5xx** → one immediate retry with backoff; then keep cache, banner, retry button.
- **Rate budget low** → skip automatic refresh, set stale, keep manual.
- **Offline** → cached list + offline banner; actions queue nothing (no offline mutation).
- **Single-flight** → one library sync and one show refresh at a time; concurrent calls return `409`.
- **Clock** → all day boundaries in `Europe/Berlin`; tests freeze time with `TestClock`.
- **DST** → derive local dates from the stored local date, not from UTC arithmetic.
- **Far-future undercount** → if the 6–12 month slice is sparse, the UI still shows it; copy says "not yet announced" rather than "no concert" in the empty state.

---

## 15. Security

- No app authentication; trust the LAN. Bind `0.0.0.0` deliberately.
- Spotify OAuth is desktop-only; `127.0.0.1` redirect; `state` + verifier server-side, single-use, 10-minute TTL.
- Refresh token file `0600`; access token in memory; never log tokens or the API key.
- Ticket links open in a new tab with `rel="noopener noreferrer"`.
- Escape all user/source text in views (Effect UI builders do this; never inject raw HTML).
- No third-party scripts, analytics, or fonts.
- The server rejects requests with an `Origin` that is not `APP_ORIGIN` for mutations (best-effort CSRF defence on a trusted LAN).

---

## 16. Testing

### Unit (`vitest`)

- `normalizeName`: diacritics, `&`, leading `The`, feat tails, punctuation.
- Candidate scoring and tribute rejection.
- `geohash` against known coordinates (Cologne → `u1hcy…`).
- Haversine Cologne → Düsseldorf ≈ 34 km.
- Dedupe key and query-time grouping.
- Ticketmaster event mapping from a fixture (status, timezone, missing venue coords, festival flag).
- Settings validation (radius bounds, city exists).

### Component (Effect UI)

- **Story** for every `update` branch: filter changes, reset, review action states, empty states.
- **Scene** for the filter bar: input/select/range emit the right messages; list renders day headings and rows.
- **Play** for the list flow with a fake `ConcertsClient`/HTTP layer: type a search, debounce elapses, rows appear, empty state renders.
- **Play** for one review action: approve updates the candidate and the badge.

### Server

- `HttpApi` integration with a temporary SQLite file: settings round-trip, shows query filters, review approve/reject/reset, merge, 409 single-flight.
- `TicketmasterSource` against recorded JSON fixtures (not live calls).
- `SpotifyClient` pagination against fixtures, including 403 playlists and local files.
- Migration test: fresh DB → migrate → schema version; corrupt file → backup + recreate.

### Not tested

- No browser E2E (Playwright) in v1.
- No live API calls in CI; fixtures only.

---

## 17. Acceptance criteria

The app is done when:

1. `pnpm install && pnpm dev` starts the client on `5173` and the API on `3000`; the phone can open `http://<laptop-ip>:5173` and see the list.
2. `pnpm build && pnpm start` serves the built client and API from one origin on `3000`.
3. The desktop can complete Spotify OAuth with the registered `127.0.0.1:3000` redirect; the token survives restarts and refreshes automatically.
4. The library sync reads owned/collaborative playlists, Liked Songs, and followed artists; unreadable followed playlists are listed in the notice; no 403 spam.
5. Artists are deduplicated by Spotify id; local files and null ids are skipped.
6. Matching auto-accepts only single exact candidates with upcoming events; ambiguous artists appear in review; unmatched artists appear in the unmatched bucket.
7. Approve/reject/skip/manual/merge/reset all work and survive a refresh; rejected stays rejected.
8. The show scan fetches the 12-month area in ≤3 requests for the Cologne default; results are deduped and grouped.
9. The list shows one row per show, day headings, distance, status badges, ticket links, and the source footer.
10. Filters (distance, date range, search, festivals, cancelled) work and are reflected in the query.
11. City and radius changes refetch and swap the list; settings persist across devices.
12. A failed scan keeps the previous list, shows a banner and a working retry; a 429 does not wipe the cache.
13. The six-month Spotify refresh-token expiry produces a clear desktop re-auth path, not a silent failure.
14. Unit, Story, Scene, Play, and server tests pass; `tsc --noEmit` passes with `exactOptionalPropertyTypes`.
15. `docs/runbook.md` explains first run, Spotify app setup, phone access, re-auth, reset, and the Ticketmaster coverage gap.

---

## 18. Implementation tickets

Ordered. Each is sized for one agent session and links to the sections above.

| # | Ticket | Depends on | Primary files |
|---|---|---|---|
| 1 | Scaffold and toolchain | — | `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts` |
| 2 | Domain schemas and HttpApi contract | 1 | `src/domain/*`, `src/domain/ConcertsApi.ts` |
| 3 | SQLite store and migrations | 2 | `src/server/db/*` |
| 4 | Spotify OAuth and token storage | 3 | `src/server/auth/*` |
| 5 | Spotify library ingestion | 4 | `src/server/spotify/*` |
| 6 | Ticketmaster source and area sync | 3 | `src/server/source/*`, `src/server/shows/ShowSync.ts` |
| 7 | Artist matching engine | 5, 6 | `src/server/matching/*` |
| 8 | Show query service | 6, 7 | `src/server/shows/ShowQuery.ts` |
| 9 | App shell, routes, queries | 2, 8 | `src/App.ts`, `src/routes.ts`, `src/concerts/services`, `src/concerts/queries` |
| 10 | List page and filters | 9 | `src/pages/ListPage.ts`, `src/concerts/components/*` |
| 11 | Review queue UI | 7, 9 | `src/pages/ReviewPage.ts` |
| 12 | Settings page | 3, 9 | `src/pages/SettingsPage.ts` |
| 13 | Test suite and fixtures | 10, 11, 12 | `src/**/*.test.ts`, `fixtures/*` |
| 14 | Runbook and LAN verification | 13 | `docs/runbook.md` |

### Per-ticket acceptance criteria

**1 — Scaffold and toolchain**
`effect@4.2.0` exact and lockfile committed; Vite host/port/proxy configured; `tsc --noEmit` passes with strict + exactOptionalPropertyTypes; `/api/health` returns 200; dev starts both processes; build + start serves the client.

**2 — Domain schemas and HttpApi contract**
All schemas compile; `Show`, `Settings`, `ReviewItem`, error types exported; `ConcertsApi` defines every endpoint in §7; client and server import the same contract; no server imports from the client side.

**3 — SQLite store and migrations**
All §6 tables created; WAL/foreign keys/busy timeout set; migrations idempotent; integrity check + backup/reset; settings and sync-state services; temp-DB integration test.

**4 — Spotify OAuth**
PKCE login/callback works against Spotify; state/verifier single-use and TTL; refresh and 401 retry; refresh-token rotation handled; `auth.json` 0600 and atomic; `/auth/status` reports `needsReauth`; `invalid_grant` path tested.

**5 — Library ingestion**
Owned/collaborative playlists read with snapshot skipping; Liked Songs and followed artists paginated; unreadable playlists recorded and not fetched; local files, null ids, podcasts skipped; artist sources deduped; sync counts returned.

**6 — Ticketmaster source**
Geohash area query with km radius, 12-month window, 2 rps; pagination and month-splitting past 1,000; event mapping including timezone/status/venue coordinates; dedupe key; festival flag; partial-failure semantics; fixture tests; no live calls in tests.

**7 — Matching engine**
Normalization and variants; candidate search and scoring; tribute rejection; area validation from local events; auto-accept rule; queue and unmatched rows; approve/reject/skip/manual/merge/reset; incremental rules; unit tests for the tricky names ("Die Ärzte" / "Die Arzte").

**8 — Show query**
Intersection with approved/auto matches; radius and date filters; cancelled default; dedupe grouping and artist union; distance and missing-coordinate counts; search; ordering; `meta` timestamps and flags; integration test on a seeded DB.

**9 — App shell**
Typed routes `/`, `/review`, `/settings`, catch-all; router navigation; header/nav/badge; timestamps; banners; shared client Layers; no client import of server code.

**10 — List page**
Two-line rows, day groups, status badges, ticket links, sticky filter bar, mobile layout, all empty/loading/stale/partial states, footer note and missing-coordinate count.

**11 — Review UI**
Candidates with evidence; approve/reject/skip/manual/merge/reset; bulk exact approve; unmatched section; badge refresh; error toasts; mobile layout.

**12 — Settings UI**
Searchable city list, radius slider, save + area refresh, auth status and re-login, reset with confirmation, persistence across devices.

**13 — Tests**
Unit, Story, Scene, Play, server integration, migration and corruption tests; fixtures for Spotify and Ticketmaster; `pnpm test` and `tsc --noEmit` green.

**14 — Runbook**
First run, Spotify app creation and redirect URI, Ticketmaster key, phone access, re-auth, reset, backup/restore, known coverage gap, quota behaviour.

---

## 19. Open risks

- **Effect UI is experimental** and may break in 4.3. Pin 4.2.0; keep the UI surface small; read `node_modules/effect/AGENTS.md` before upgrading.
- **Ticketmaster coverage** under-represents Eventim/DICE club shows. Accepted for v1 and disclosed in the footer.
- **Spotify dev-mode restrictions** (followed playlists, 6-month refresh token) are permanent for a personal app; the UI and runbook must treat them as normal.
- **Artist matching is probabilistic.** The review queue is the escape hatch; do not auto-accept more aggressively without evidence.
- **Far-future sparsity** is a data reality, not a bug; the copy must say "not yet announced".
