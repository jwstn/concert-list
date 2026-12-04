import { createHash } from "node:crypto"
import { Context, Effect, Layer } from "effect"
import { findCity } from "../../domain/cities.ts"
import { Conflict } from "../../domain/Errors.ts"
import { ShowRefreshResult } from "../../domain/Show.ts"
import { Store } from "../db/Store.ts"
import type { SourceError } from "../errors.ts"
import { Matcher } from "../matching/Matcher.ts"
import { ConcertSource } from "../source/ConcertSource.ts"
import { addMonths, daysAgoInstant, todayInBerlin } from "../time.ts"

const eventId = (source: string, sourceEventId: string): string =>
  createHash("sha256").update(`${source}:${sourceEventId}`).digest("hex")

export class ShowSync extends Context.Service<
  ShowSync,
  {
    readonly refresh: Effect.Effect<ShowRefreshResult, SourceError | Conflict>
  }
>()("concert-list/ShowSync") {
  static readonly layer = Layer.effect(
    ShowSync,
    Effect.gen(function* () {
      const store = yield* Store
      const source = yield* ConcertSource
      const matcher = yield* Matcher
      let running = false

      const refresh = Effect.suspend(() => {
        if (running) {
          return Effect.fail(new Conflict({ message: "A show refresh is already running" }))
        }
        running = true
        return Effect.gen(function* () {
          const settings = yield* store.getSettings.pipe(Effect.orDie)
          const city = findCity(settings.cityId)
          if (city === undefined) {
            return yield* Effect.fail(new Conflict({ message: "Unknown home city" }))
          }

          const from = todayInBerlin()
          const to = addMonths(from, 12)
          const startedAt = new Date().toISOString()
          const events = yield* source.scanArea({
            center: { latitude: city.latitude, longitude: city.longitude },
            radiusKm: settings.radiusKm,
            from,
            to,
          })

          const inputs = events.map((event) => ({
            id: eventId(source.name, event.sourceEventId),
            source: source.name,
            sourceEventId: event.sourceEventId,
            title: event.title,
            startAt: event.startAt,
            localDate: event.localDate,
            localTime: event.localTime,
            timezone: event.timezone,
            status: event.status,
            venueName: event.venueName,
            venueCity: event.venueCity,
            venueCountry: event.venueCountry,
            venueLat: event.venueLat,
            venueLon: event.venueLon,
            ticketUrl: event.ticketUrl,
            isFestival: event.isFestival,
            dedupeKey: event.dedupeKey,
            attractions: event.attractions,
            scanCenterLat: city.latitude,
            scanCenterLon: city.longitude,
            scanRadiusKm: settings.radiusKm,
          }))

          const result = yield* store
            .upsertEvents(inputs, { from, to, startedAt })
            .pipe(Effect.orDie)
          yield* store.pruneEvents(daysAgoInstant(7)).pipe(Effect.orDie)

          const syncedAt = new Date().toISOString()
          yield* store.setSyncState("shows.syncedAt", syncedAt).pipe(Effect.orDie)
          yield* store.setSyncState("shows.windowFrom", from).pipe(Effect.orDie)
          yield* store.setSyncState("shows.windowTo", to).pipe(Effect.orDie)
          yield* store
            .setSyncState("shows.scanCentre", JSON.stringify({ latitude: city.latitude, longitude: city.longitude }))
            .pipe(Effect.orDie)
          yield* store.setSyncState("shows.scanRadiusKm", String(settings.radiusKm)).pipe(Effect.orDie)
          yield* store.setSyncState("shows.partial", "0").pipe(Effect.orDie)
          yield* store.setSyncState("shows.lastError", "").pipe(Effect.orDie)

          yield* matcher.matchPending

          return new ShowRefreshResult({
            events: events.length,
            added: result.added,
            updated: result.updated,
            removed: result.removed,
            syncedAt,
          })
        }).pipe(
          Effect.tapError((error) =>
            Effect.all([
              store.setSyncState("shows.lastError", String(error)),
              store.setSyncState("shows.lastErrorAt", new Date().toISOString()),
              store.setSyncState("shows.partial", "1"),
            ]).pipe(Effect.orDie),
          ),
          Effect.ensuring(Effect.sync(() => {
            running = false
          })),
        )
      })

      return ShowSync.of({ refresh })
    }),
  )
}
