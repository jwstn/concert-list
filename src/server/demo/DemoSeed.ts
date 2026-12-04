import { createHash } from "node:crypto"
import { Context, Effect, Layer } from "effect"
import { findCity } from "../../domain/cities.ts"
import { env } from "../config.ts"
import { Store } from "../db/Store.ts"
import { ConcertSource } from "../source/ConcertSource.ts"
import { addMonths, todayInBerlin } from "../time.ts"

const demoArtistName = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const eventId = (source: string, sourceEventId: string): string =>
  createHash("sha256").update(`${source}:${sourceEventId}`).digest("hex")

const artistNames = [
  "Bicep",
  "Moderat",
  "Die Ärzte",
  "Kafvka",
  "SLANDER",
  "Röyksopp",
  "Bonobo",
  "The Blaze",
  "HVOB",
  "Extrawelt",
  "Local Support Act",
]

export class DemoSeed extends Context.Service<
  DemoSeed,
  {
    readonly ensure: Effect.Effect<boolean>
  }
>()("concert-list/DemoSeed") {
  static readonly layer = Layer.effect(
    DemoSeed,
    Effect.gen(function* () {
      const store = yield* Store
      const source = yield* ConcertSource

      const ensure = Effect.gen(function* () {
        if (!env.demoMode || !source.demo) return false
        if ((yield* store.countArtists.pipe(Effect.orDie)) > 0) return false

        const artists = artistNames.map((name) => ({
          id: `demo-artist-${demoArtistName(name)}`,
          name,
          imageUrl: null,
          sources: [{ kind: "liked" as const, sourceId: "" }],
        }))
        yield* store.syncLibrary(artists, []).pipe(Effect.orDie)

        for (const artist of artists) {
          const candidates = yield* source.findCandidates(artist.name)
          const first = candidates[0]
          if (first !== undefined) {
            yield* store
              .upsertDecision(
                {
                  spotifyArtistId: artist.id,
                  status: "approved",
                  attractionId: first.attractionId,
                  decidedBy: "user",
                },
                1,
              )
              .pipe(Effect.orDie)
            yield* store
              .replaceCandidates(artist.id, [
                {
                  attractionId: first.attractionId,
                  name: first.name,
                  score: 1,
                  upcomingCount: 1,
                  sampleShows: [],
                },
              ])
              .pipe(Effect.orDie)
          }
        }

        const city = findCity("cologne")
        if (city === undefined) return false
        const from = todayInBerlin()
        const to = addMonths(from, 12)
        const startedAt = new Date().toISOString()
        const events = yield* source.scanArea({
          center: { latitude: city.latitude, longitude: city.longitude },
          radiusKm: 250,
          from,
          to,
        })
        yield* store
          .upsertEvents(
            events.map((event) => ({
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
              scanRadiusKm: 250,
            })),
            { from, to, startedAt },
          )
          .pipe(Effect.orDie)

        const syncedAt = new Date().toISOString()
        yield* store.setSyncState("library.syncedAt", syncedAt).pipe(Effect.orDie)
        yield* store.setSyncState("shows.syncedAt", syncedAt).pipe(Effect.orDie)
        return true
      }).pipe(Effect.catch(() => Effect.succeed(false)))

      return DemoSeed.of({ ensure })
    }),
  )
}
