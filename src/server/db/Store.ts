import { Context, Effect, Layer } from "effect"
import { SqlClient, SqlError } from "effect/sql"
import { DEFAULT_CITY_ID, findCity } from "../../domain/cities.ts"
import { normalizeName } from "../../domain/normalize.ts"
import type { EventStatus, MatchStatus } from "../../domain/Show.ts"
import { Settings, defaultSettings } from "../../domain/Settings.ts"

export interface ArtistSourceInput {
  readonly kind: "playlist" | "liked" | "followed"
  readonly sourceId: string
}

export interface ArtistInput {
  readonly id: string
  readonly name: string
  readonly imageUrl: string | null
  readonly sources: ReadonlyArray<ArtistSourceInput>
}

export interface UnreadablePlaylistInput {
  readonly id: string
  readonly name: string
  readonly ownerName: string | null
  readonly snapshotId: string | null
}

export interface StoredCandidate {
  readonly attractionId: string
  readonly name: string
  readonly score: number
  readonly upcomingCount: number
  readonly sampleShows: ReadonlyArray<string>
}

export interface StoredDecision {
  readonly spotifyArtistId: string
  readonly status: MatchStatus
  readonly attractionId: string | null
  readonly decidedBy: "auto" | "user"
}

export interface ArtistRecord {
  readonly id: string
  readonly name: string
  readonly normalizedName: string
  readonly sources: ReadonlyArray<string>
}

export interface EventAttractionInput {
  readonly attractionId: string
  readonly name: string
}

export interface EventInput {
  readonly id: string
  readonly source: string
  readonly sourceEventId: string
  readonly title: string
  readonly startAt: string
  readonly localDate: string
  readonly localTime: string | null
  readonly timezone: string
  readonly status: EventStatus
  readonly venueName: string
  readonly venueCity: string | null
  readonly venueCountry: string | null
  readonly venueLat: number | null
  readonly venueLon: number | null
  readonly ticketUrl: string | null
  readonly isFestival: boolean
  readonly dedupeKey: string
  readonly attractions: ReadonlyArray<EventAttractionInput>
  readonly scanCenterLat: number
  readonly scanCenterLon: number
  readonly scanRadiusKm: number
}

export interface ShowQueryRow {
  readonly id: string
  readonly title: string
  readonly start_at: string
  readonly local_date: string
  readonly local_time: string | null
  readonly status: string
  readonly is_festival: number
  readonly venue_name: string
  readonly venue_city: string | null
  readonly venue_country: string | null
  readonly venue_lat: number | null
  readonly venue_lon: number | null
  readonly ticket_url: string | null
  readonly dedupe_key: string
  readonly source: string
  readonly attraction_id: string
  readonly spotify_artist_id: string
  readonly spotify_artist_name: string
}

export interface UpsertEventsResult {
  readonly added: number
  readonly updated: number
  readonly removed: number
}

export interface ReviewArtist {
  readonly id: string
  readonly name: string
  readonly sources: ReadonlyArray<string>
}

type DbEffect<A> = Effect.Effect<A, SqlError.SqlError>

const nowIso = (): string => new Date().toISOString()

const rowValue = (row: Record<string, unknown>, key: string): string | null => {
  const value = row[key]
  return typeof value === "string" ? value : value == null ? null : String(value)
}

export class Store extends Context.Service<
  Store,
  {
    readonly getSettings: DbEffect<Settings>
    readonly putSettings: (settings: Settings) => DbEffect<Settings>
    readonly getSyncState: (key: string) => DbEffect<string | null>
    readonly getSyncStateAll: DbEffect<Record<string, string>>
    readonly setSyncState: (key: string, value: string) => DbEffect<void>
    readonly syncLibrary: (
      artists: ReadonlyArray<ArtistInput>,
      unreadable: ReadonlyArray<UnreadablePlaylistInput>,
    ) => DbEffect<void>
    readonly listArtists: DbEffect<ReadonlyArray<ArtistRecord>>
    readonly artistExists: (artistId: string) => DbEffect<boolean>
    readonly listArtistsWithoutDecision: DbEffect<ReadonlyArray<ArtistRecord>>
    readonly listUnreadable: DbEffect<ReadonlyArray<{ id: string; name: string }>>
    readonly countArtists: DbEffect<number>
    readonly replaceCandidates: (artistId: string, candidates: ReadonlyArray<StoredCandidate>) => DbEffect<void>
    readonly listCandidates: (artistId: string) => DbEffect<ReadonlyArray<StoredCandidate>>
    readonly getDecision: (artistId: string) => DbEffect<StoredDecision | null>
    readonly upsertDecision: (decision: StoredDecision, score: number | null) => DbEffect<void>
    readonly deleteDecision: (artistId: string) => DbEffect<void>
    readonly listReviewArtists: DbEffect<ReadonlyArray<ReviewArtist>>
    readonly listUnmatchedArtists: DbEffect<ReadonlyArray<ReviewArtist>>
    readonly pendingReviewCount: DbEffect<number>
    readonly unmatchedCount: DbEffect<number>
    readonly matchedAttractionIds: DbEffect<ReadonlySet<string>>
    readonly upcomingByAttraction: (
      from: string,
      to: string,
    ) => DbEffect<ReadonlyMap<string, { count: number; samples: ReadonlyArray<string> }>>
    readonly upsertEvents: (
      events: ReadonlyArray<EventInput>,
      scan: { from: string; to: string; startedAt: string },
    ) => DbEffect<UpsertEventsResult>
    readonly pruneEvents: (beforeIso: string) => DbEffect<void>
    readonly queryShowRows: (from: string, to: string) => DbEffect<ReadonlyArray<ShowQueryRow>>
    readonly reset: DbEffect<void>
  }
>()("concert-list/Store") {
  static readonly layer = Layer.effect(
    Store,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient

      const getSettings = Effect.gen(function* () {
        const rows = yield* sql<{ key: string; value: string }>`SELECT key, value FROM settings`
        const map = new Map(rows.map((row) => [row.key, row.value]))
        const cityId = map.get("home.cityId") ?? DEFAULT_CITY_ID
        const radiusKm = Number(map.get("home.radiusKm") ?? "100")
        const city = findCity(cityId)
        return new Settings({
          cityId: city === undefined ? DEFAULT_CITY_ID : cityId,
          radiusKm: Number.isFinite(radiusKm) ? radiusKm : 100,
        })
      })

      const putSettings = Effect.fn("Store.putSettings")(function* (settings: Settings) {
        const now = nowIso()
        const statements = [
          sql`INSERT INTO settings (key, value, updated_at) VALUES ('home.cityId', ${settings.cityId}, ${now})
              ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          sql`INSERT INTO settings (key, value, updated_at) VALUES ('home.radiusKm', ${String(settings.radiusKm)}, ${now})
              ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        ]
        yield* sql.withTransaction(Effect.all(statements, { discard: true }))
        return settings
      })

      const getSyncState = (key: string) =>
        Effect.map(
          sql<{ value: string }>`SELECT value FROM sync_state WHERE key = ${key}`,
          (rows) => rows[0]?.value ?? null,
        )

      const getSyncStateAll = Effect.map(
        sql<{ key: string; value: string }>`SELECT key, value FROM sync_state`,
        (rows) => Object.fromEntries(rows.map((row) => [row.key, row.value])),
      )

      const setSyncState = (key: string, value: string) =>
        sql`INSERT INTO sync_state (key, value, updated_at) VALUES (${key}, ${value}, ${nowIso()})
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`.pipe(
          Effect.asVoid,
        )

      const syncLibrary = Effect.fn("Store.syncLibrary")(function* (
        artists: ReadonlyArray<ArtistInput>,
        unreadable: ReadonlyArray<UnreadablePlaylistInput>,
      ) {
        const now = nowIso()
        const previousRows = yield* sql<{ id: string; name: string }>`
          SELECT id, name FROM spotify_artists`
        const previousNames = new Map(previousRows.map((row) => [row.id, row.name]))
        yield* sql.withTransaction(
          Effect.gen(function* () {
            for (const artist of artists) {
              const previousName = previousNames.get(artist.id)
              if (previousName !== undefined && previousName !== artist.name) {
                yield* sql`DELETE FROM match_candidates WHERE spotify_artist_id = ${artist.id}`
                yield* sql`DELETE FROM match_decisions
                  WHERE spotify_artist_id = ${artist.id} AND decided_by = 'auto'`
                yield* sql`UPDATE match_decisions
                  SET status = 'skipped', attraction_id = NULL, updated_at = ${now}
                  WHERE spotify_artist_id = ${artist.id} AND decided_by = 'user'`
              }
              const normalized = normalizeName(artist.name)
              yield* sql`INSERT INTO spotify_artists
                  (id, name, normalized_name, image_url, first_seen_at, last_seen_at)
                VALUES (${artist.id}, ${artist.name}, ${normalized}, ${artist.imageUrl}, ${now}, ${now})
                ON CONFLICT(id) DO UPDATE SET
                  name = excluded.name,
                  normalized_name = excluded.normalized_name,
                  image_url = excluded.image_url,
                  last_seen_at = excluded.last_seen_at`
            }

            yield* sql`DELETE FROM artist_sources`
            for (const artist of artists) {
              for (const source of artist.sources) {
                yield* sql`INSERT OR IGNORE INTO artist_sources
                    (spotify_artist_id, kind, source_id)
                  VALUES (${artist.id}, ${source.kind}, ${source.sourceId})`
              }
            }

            yield* sql`DELETE FROM unreadable_playlists`
            for (const playlist of unreadable) {
              yield* sql`INSERT INTO unreadable_playlists
                  (id, name, owner_name, snapshot_id, seen_at)
                VALUES (${playlist.id}, ${playlist.name}, ${playlist.ownerName}, ${playlist.snapshotId}, ${now})`
            }

            yield* sql`DELETE FROM spotify_artists
              WHERE last_seen_at < ${now}
                AND NOT EXISTS (
                  SELECT 1 FROM match_decisions d
                  WHERE d.spotify_artist_id = spotify_artists.id AND d.decided_by = 'user'
                )`
          }),
        )
      })

      const sourcesFor = Effect.fn("Store.sourcesFor")(function* (artistIds: ReadonlyArray<string>) {
        if (artistIds.length === 0) return new Map<string, string[]>()
        const placeholders = artistIds.map(() => "?").join(", ")
        const rows = yield* sql.unsafe<{ spotify_artist_id: string; kind: string }>(
          `SELECT spotify_artist_id, kind FROM artist_sources WHERE spotify_artist_id IN (${placeholders})`,
          [...artistIds],
        )
        const map = new Map<string, string[]>()
        for (const row of rows) {
          const list = map.get(row.spotify_artist_id) ?? []
          if (!list.includes(row.kind)) list.push(row.kind)
          map.set(row.spotify_artist_id, list)
        }
        return map
      })

      const artistExists = (artistId: string) =>
        Effect.map(
          sql<{ ok: number }>`SELECT 1 AS ok FROM spotify_artists WHERE id = ${artistId}`,
          (rows) => rows.length > 0,
        )

      const listArtists = Effect.gen(function* () {
        const rows = yield* sql<{ id: string; name: string; normalized_name: string }>`
          SELECT id, name, normalized_name FROM spotify_artists ORDER BY name COLLATE NOCASE`
        const sources = yield* sourcesFor(rows.map((row) => row.id))
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          normalizedName: row.normalized_name,
          sources: sources.get(row.id) ?? [],
        }))
      })

      const listArtistsWithoutDecision = Effect.gen(function* () {
        const rows = yield* sql<{ id: string; name: string; normalized_name: string }>`
          SELECT a.id, a.name, a.normalized_name
          FROM spotify_artists a
          LEFT JOIN match_decisions d ON d.spotify_artist_id = a.id
          WHERE d.spotify_artist_id IS NULL
          ORDER BY a.name COLLATE NOCASE`
        const sources = yield* sourcesFor(rows.map((row) => row.id))
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          normalizedName: row.normalized_name,
          sources: sources.get(row.id) ?? [],
        }))
      })

      const listUnreadable = Effect.map(
        sql<{ id: string; name: string }>`SELECT id, name FROM unreadable_playlists ORDER BY name COLLATE NOCASE`,
        (rows) => rows.map((row) => ({ id: row.id, name: row.name })),
      )

      const countArtists = Effect.map(
        sql<{ count: number }>`SELECT COUNT(*) AS count FROM spotify_artists`,
        (rows) => rows[0]?.count ?? 0,
      )

      const replaceCandidates = (artistId: string, candidates: ReadonlyArray<StoredCandidate>) =>
        sql.withTransaction(
          Effect.gen(function* () {
            yield* sql`DELETE FROM match_candidates WHERE spotify_artist_id = ${artistId}`
            for (const candidate of candidates) {
              yield* sql`INSERT INTO match_candidates
                  (spotify_artist_id, attraction_id, name, score, upcoming_count, sample_event_ids, fetched_at)
                VALUES (${artistId}, ${candidate.attractionId}, ${candidate.name}, ${candidate.score},
                  ${candidate.upcomingCount}, ${JSON.stringify(candidate.sampleShows)}, ${nowIso()})`
            }
          }),
        )

      const listCandidates = (artistId: string) =>
        Effect.map(
          sql<{
            attraction_id: string
            name: string
            score: number
            upcoming_count: number
            sample_event_ids: string
          }>`SELECT attraction_id, name, score, upcoming_count, sample_event_ids
             FROM match_candidates WHERE spotify_artist_id = ${artistId}
             ORDER BY score DESC, upcoming_count DESC, name COLLATE NOCASE`,
          (rows) =>
            rows.map((row) => ({
              attractionId: row.attraction_id,
              name: row.name,
              score: row.score,
              upcomingCount: row.upcoming_count,
              sampleShows: JSON.parse(row.sample_event_ids) as string[],
            })),
        )

      const getDecision = (artistId: string) =>
        Effect.map(
          sql<{ status: MatchStatus; attraction_id: string | null; decided_by: "auto" | "user" }>`
            SELECT status, attraction_id, decided_by FROM match_decisions WHERE spotify_artist_id = ${artistId}`,
          (rows) => {
            const row = rows[0]
            return row === undefined
              ? null
              : {
                  spotifyArtistId: artistId,
                  status: row.status,
                  attractionId: row.attraction_id,
                  decidedBy: row.decided_by,
                }
          },
        )

      const upsertDecision = (decision: StoredDecision, score: number | null) => {
        const now = nowIso()
        return sql`INSERT INTO match_decisions
            (spotify_artist_id, status, attraction_id, decided_by, score, evidence, decided_at, updated_at)
          VALUES (${decision.spotifyArtistId}, ${decision.status}, ${decision.attractionId},
            ${decision.decidedBy}, ${score}, '{}', ${now}, ${now})
          ON CONFLICT(spotify_artist_id) DO UPDATE SET
            status = excluded.status,
            attraction_id = excluded.attraction_id,
            decided_by = excluded.decided_by,
            score = excluded.score,
            updated_at = excluded.updated_at`.pipe(Effect.asVoid)
      }

      const deleteDecision = (artistId: string) =>
        sql.withTransaction(
          Effect.gen(function* () {
            yield* sql`DELETE FROM match_decisions WHERE spotify_artist_id = ${artistId}`
            yield* sql`DELETE FROM match_candidates WHERE spotify_artist_id = ${artistId}`
          }),
        )

      const reviewArtistsQuery = (where: string) =>
        Effect.gen(function* () {
          const rows = yield* sql.unsafe<{ id: string; name: string }>(
            `SELECT a.id, a.name FROM spotify_artists a
             LEFT JOIN match_decisions d ON d.spotify_artist_id = a.id
             WHERE ${where} ORDER BY a.name COLLATE NOCASE`,
          )
          const sources = yield* sourcesFor(rows.map((row) => row.id))
          return rows.map((row) => ({ id: row.id, name: row.name, sources: sources.get(row.id) ?? [] }))
        })

      const listReviewArtists = reviewArtistsQuery("(d.spotify_artist_id IS NULL OR d.status = 'skipped')")
      const listUnmatchedArtists = reviewArtistsQuery("d.status = 'unmatched'")

      const pendingReviewCount = Effect.map(
        sql<{ count: number }>`SELECT COUNT(*) AS count FROM spotify_artists a
          LEFT JOIN match_decisions d ON d.spotify_artist_id = a.id
          WHERE d.spotify_artist_id IS NULL OR d.status = 'skipped'`,
        (rows) => rows[0]?.count ?? 0,
      )

      const unmatchedCount = Effect.map(
        sql<{ count: number }>`SELECT COUNT(*) AS count FROM match_decisions WHERE status = 'unmatched'`,
        (rows) => rows[0]?.count ?? 0,
      )

      const upcomingByAttraction = (from: string, to: string) =>
        Effect.map(
          sql<{ attraction_id: string; title: string }>`
            SELECT ea.attraction_id, e.title
            FROM event_attractions ea
            JOIN events e ON e.id = ea.event_id
            WHERE e.local_date >= ${from} AND e.local_date <= ${to}
              AND e.status NOT IN ('cancelled')
            ORDER BY e.start_at ASC`,
          (rows) => {
            const map = new Map<string, { count: number; samples: string[] }>()
            for (const row of rows) {
              const entry = map.get(row.attraction_id) ?? { count: 0, samples: [] }
              entry.count += 1
              if (entry.samples.length < 3) entry.samples.push(row.title)
              map.set(row.attraction_id, entry)
            }
            return map
          },
        )

      const matchedAttractionIds = Effect.map(
        sql<{ attraction_id: string }>`SELECT DISTINCT attraction_id FROM match_decisions
          WHERE status IN ('auto','approved') AND attraction_id IS NOT NULL`,
        (rows) => new Set(rows.map((row) => row.attraction_id)),
      )

      const upsertEvents = Effect.fn("Store.upsertEvents")(function* (
        events: ReadonlyArray<EventInput>,
        scan: { from: string; to: string; startedAt: string },
      ) {
        const existing = yield* sql<{ id: string }>`SELECT id FROM events`
        const existingIds = new Set(existing.map((row) => row.id))

        const windowRows = yield* sql<{ id: string }>`
          SELECT id FROM events
          WHERE local_date >= ${scan.from} AND local_date <= ${scan.to}`
        const seenIds = new Set(events.map((event) => event.id))
        const removedRows = windowRows.filter((row) => !seenIds.has(row.id))

        yield* sql.withTransaction(
          Effect.gen(function* () {
            for (const event of events) {
              yield* sql`INSERT INTO events
                  (id, source, source_event_id, title, start_at, local_date, local_time, timezone,
                   status, venue_name, venue_city, venue_country, venue_lat, venue_lon, ticket_url,
                   is_festival, dedupe_key, first_seen_at, last_seen_at,
                   scan_center_lat, scan_center_lon, scan_radius_km)
                VALUES (${event.id}, ${event.source}, ${event.sourceEventId}, ${event.title}, ${event.startAt},
                  ${event.localDate}, ${event.localTime}, ${event.timezone}, ${event.status}, ${event.venueName},
                  ${event.venueCity}, ${event.venueCountry}, ${event.venueLat}, ${event.venueLon}, ${event.ticketUrl},
                  ${event.isFestival ? 1 : 0}, ${event.dedupeKey}, ${scan.startedAt}, ${scan.startedAt},
                  ${event.scanCenterLat}, ${event.scanCenterLon}, ${event.scanRadiusKm})
                ON CONFLICT(source, source_event_id) DO UPDATE SET
                  title = excluded.title,
                  start_at = excluded.start_at,
                  local_date = excluded.local_date,
                  local_time = excluded.local_time,
                  timezone = excluded.timezone,
                  status = excluded.status,
                  venue_name = excluded.venue_name,
                  venue_city = excluded.venue_city,
                  venue_country = excluded.venue_country,
                  venue_lat = excluded.venue_lat,
                  venue_lon = excluded.venue_lon,
                  ticket_url = excluded.ticket_url,
                  is_festival = excluded.is_festival,
                  dedupe_key = excluded.dedupe_key,
                  last_seen_at = excluded.last_seen_at,
                  scan_center_lat = excluded.scan_center_lat,
                  scan_center_lon = excluded.scan_center_lon,
                  scan_radius_km = excluded.scan_radius_km`

              yield* sql`DELETE FROM event_attractions WHERE event_id = ${event.id}`
              for (const attraction of event.attractions) {
                yield* sql`INSERT OR IGNORE INTO event_attractions (event_id, source, attraction_id, name)
                  VALUES (${event.id}, ${event.source}, ${attraction.attractionId}, ${attraction.name})`
              }
              yield* sql`INSERT OR IGNORE INTO event_sources (event_id, source, source_event_id)
                VALUES (${event.id}, ${event.source}, ${event.sourceEventId})`
            }

            for (const row of removedRows) {
              yield* sql`DELETE FROM events WHERE id = ${row.id}`
            }
          }),
        )

        const added = events.filter((event) => !existingIds.has(event.id)).length
        return { added, updated: events.length - added, removed: removedRows.length }
      })

      const pruneEvents = (beforeIso: string) =>
        sql`DELETE FROM events WHERE start_at < ${beforeIso}`.pipe(Effect.asVoid)

      const queryShowRows = (from: string, to: string) =>
        sql<ShowQueryRow>`
          SELECT e.id, e.title, e.start_at, e.local_date, e.local_time, e.status, e.is_festival,
                 e.venue_name, e.venue_city, e.venue_country, e.venue_lat, e.venue_lon,
                 e.ticket_url, e.dedupe_key, e.source,
                 ea.attraction_id, d.spotify_artist_id, a.name AS spotify_artist_name
          FROM events e
          JOIN event_attractions ea ON ea.event_id = e.id
          JOIN match_decisions d ON d.attraction_id = ea.attraction_id AND d.status IN ('auto','approved')
          JOIN spotify_artists a ON a.id = d.spotify_artist_id
          WHERE e.local_date >= ${from} AND e.local_date <= ${to}
          ORDER BY e.start_at ASC`

      const reset = Effect.gen(function* () {
        yield* sql.withTransaction(
          Effect.gen(function* () {
            yield* sql`DELETE FROM event_attractions`
            yield* sql`DELETE FROM event_sources`
            yield* sql`DELETE FROM events`
            yield* sql`DELETE FROM match_candidates`
            yield* sql`DELETE FROM match_decisions`
            yield* sql`DELETE FROM artist_sources`
            yield* sql`DELETE FROM unreadable_playlists`
            yield* sql`DELETE FROM spotify_artists`
            yield* sql`DELETE FROM sync_state`
            yield* sql`DELETE FROM settings`
          }),
        )
        yield* putSettings(defaultSettings())
      })

      return Store.of({
        getSettings,
        putSettings,
        getSyncState,
        getSyncStateAll,
        setSyncState,
        syncLibrary,
        listArtists,
        artistExists,
        listArtistsWithoutDecision,
        listUnreadable,
        countArtists,
        replaceCandidates,
        listCandidates,
        getDecision,
        upsertDecision,
        deleteDecision,
        listReviewArtists,
        listUnmatchedArtists,
        pendingReviewCount,
        unmatchedCount,
        matchedAttractionIds,
        upcomingByAttraction,
        upsertEvents,
        pruneEvents,
        queryShowRows,
        reset,
      })
    }),
  )
}
