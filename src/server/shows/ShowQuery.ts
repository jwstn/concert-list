import { Context, Effect, Layer } from "effect"
import { findCity } from "../../domain/cities.ts"
import { haversineKm } from "../../domain/distance.ts"
import { Show, ShowsMeta, ShowsResponse, StatusResponse, UnreadablePlaylist } from "../../domain/Show.ts"
import { Store, type ShowQueryRow } from "../db/Store.ts"
import { ConcertSource } from "../source/ConcertSource.ts"
import { addMonths, todayInBerlin } from "../time.ts"

export interface ShowQueryInput {
  readonly from?: string | undefined
  readonly to?: string | undefined
  readonly months?: number | undefined
  readonly maxDistanceKm?: number | undefined
  readonly search?: string | undefined
  readonly includeFestivals?: boolean | undefined
  readonly includeCancelled?: boolean | undefined
}

const STALE_MS = 24 * 60 * 60 * 1000

const resolveCity = (cityId: string) => findCity(cityId) ?? findCity("cologne")!

const sourceNote = (demo: boolean): string =>
  demo
    ? "Demo data. Add a Ticketmaster API key for live shows."
    : "Live data from Ticketmaster; some club shows may be missing."

const isStale = (iso: string | null): boolean => {
  if (iso === null) return true
  const parsed = Date.parse(iso)
  return !Number.isFinite(parsed) || Date.now() - parsed > STALE_MS
}

const pickRepresentative = (rows: ReadonlyArray<ShowQueryRow>): ShowQueryRow => {
  const complete = [...rows].sort((left, right) => {
    const leftScore =
      (left.venue_lat === null ? 0 : 1) +
      (left.ticket_url === null ? 0 : 1) +
      (left.local_time === null ? 0 : 1)
    const rightScore =
      (right.venue_lat === null ? 0 : 1) +
      (right.ticket_url === null ? 0 : 1) +
      (right.local_time === null ? 0 : 1)
    if (leftScore !== rightScore) return rightScore - leftScore
    return left.start_at.localeCompare(right.start_at)
  })
  return complete[0]!
}

export class ShowQuery extends Context.Service<
  ShowQuery,
  {
    readonly list: (input: ShowQueryInput) => Effect.Effect<ShowsResponse>
    readonly status: Effect.Effect<StatusResponse>
  }
>()("concert-list/ShowQuery") {
  static readonly layer = Layer.effect(
    ShowQuery,
    Effect.gen(function* () {
      const store = yield* Store
      const source = yield* ConcertSource

      const list = (input: ShowQueryInput) =>
        Effect.gen(function* () {
          const settings = yield* store.getSettings.pipe(Effect.orDie)
          const city = resolveCity(settings.cityId)
          const from = input.from ?? todayInBerlin()
          const to = input.to ?? addMonths(from, input.months ?? 12)
          const maxDistance = Math.min(
            input.maxDistanceKm ?? settings.radiusKm,
            settings.radiusKm,
          )
          const search = (input.search ?? "").trim().toLowerCase()
          const includeFestivals = input.includeFestivals ?? true
          const includeCancelled = input.includeCancelled ?? false

          const rows = yield* store.queryShowRows(from, to).pipe(Effect.orDie)
          const state = yield* store.getSyncStateAll.pipe(Effect.orDie)
          const pendingReviews = yield* store.pendingReviewCount.pipe(Effect.orDie)
          const unmatchedArtists = yield* store.unmatchedCount.pipe(Effect.orDie)

          const groups = new Map<string, ShowQueryRow[]>()
          for (const row of rows) {
            const list = groups.get(row.dedupe_key) ?? []
            list.push(row)
            groups.set(row.dedupe_key, list)
          }

          let hiddenNoVenue = 0
          const shows: Show[] = []

          for (const groupRows of groups.values()) {
            const row = pickRepresentative(groupRows)
            if (!includeCancelled && row.status === "cancelled") continue
            if (!includeFestivals && row.is_festival === 1) continue

            const artistMap = new Map<string, string>()
            for (const entry of groupRows) {
              artistMap.set(entry.spotify_artist_id, entry.spotify_artist_name)
            }

            if (search !== "") {
              const haystack = [
                row.title,
                row.venue_name,
                row.venue_city ?? "",
                ...[...artistMap.values()],
              ]
                .join(" ")
                .toLowerCase()
              if (!haystack.includes(search)) continue
            }

            if (row.venue_lat === null || row.venue_lon === null) {
              hiddenNoVenue += 1
              continue
            }

            const distanceKm = haversineKm(
              { latitude: city.latitude, longitude: city.longitude },
              { latitude: row.venue_lat, longitude: row.venue_lon },
            )
            if (distanceKm > maxDistance) continue

            shows.push(
              new Show({
                id: row.id,
                title: row.title,
                startAt: row.start_at,
                localDate: row.local_date,
                localTime: row.local_time,
                status: row.status as Show["status"],
                isFestival: row.is_festival === 1,
                venue: {
                  name: row.venue_name,
                  city: row.venue_city,
                  country: row.venue_country,
                  latitude: row.venue_lat,
                  longitude: row.venue_lon,
                },
                distanceKm: Math.round(distanceKm * 10) / 10,
                artists: [...artistMap.entries()]
                  .map(([spotifyArtistId, name]) => ({ spotifyArtistId, name }))
                  .sort((left, right) => left.name.localeCompare(right.name)),
                ticketUrl: row.ticket_url,
                source: row.source,
              }),
            )
          }

          shows.sort((left, right) => left.startAt.localeCompare(right.startAt))

          const meta = new ShowsMeta({
            librarySyncedAt: state["library.syncedAt"] ?? null,
            showsSyncedAt: state["shows.syncedAt"] ?? null,
            pendingReviews,
            unmatchedArtists,
            hiddenNoVenue,
            stale: isStale(state["shows.syncedAt"] ?? null),
            partial: state["shows.partial"] === "1",
            radiusKm: settings.radiusKm,
            cityName: city.name,
            sourceNote: sourceNote(source.demo),
            demoMode: source.demo,
          })

          return new ShowsResponse({ shows, meta })
        })

      const status = Effect.gen(function* () {
        const settings = yield* store.getSettings.pipe(Effect.orDie)
        const city = resolveCity(settings.cityId)
        const state = yield* store.getSyncStateAll.pipe(Effect.orDie)
        const pendingReviews = yield* store.pendingReviewCount.pipe(Effect.orDie)
        const unmatchedArtists = yield* store.unmatchedCount.pipe(Effect.orDie)
        const unreadable = yield* store.listUnreadable.pipe(Effect.orDie)
        return new StatusResponse({
          librarySyncedAt: state["library.syncedAt"] ?? null,
          showsSyncedAt: state["shows.syncedAt"] ?? null,
          needsReauth: state["auth.needsReauth"] === "1",
          pendingReviews,
          unmatchedArtists,
          unreadablePlaylists: unreadable.map(
            (entry) => new UnreadablePlaylist({ id: entry.id, name: entry.name }),
          ),
          rateLimitAvailable:
            state["shows.rateLimitAvailable"] === undefined
              ? null
              : Number(state["shows.rateLimitAvailable"]),
          stale: isStale(state["shows.syncedAt"] ?? null),
          partial: state["shows.partial"] === "1",
          lastError: state["shows.lastError"] === "" ? null : state["shows.lastError"] ?? null,
          radiusKm: settings.radiusKm,
          cityId: settings.cityId,
          cityName: city.name,
          demoMode: source.demo,
          sourceNote: sourceNote(source.demo),
        })
      })

      return ShowQuery.of({ list, status })
    }),
  )
}
