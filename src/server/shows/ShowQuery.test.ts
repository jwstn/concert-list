import { Effect, Layer, ManagedRuntime } from "effect"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { makeDbLive } from "../db/Db.ts"
import { Store } from "../db/Store.ts"
import { ConcertSource } from "../source/ConcertSource.ts"
import { ShowQuery } from "./ShowQuery.ts"

const SourceLive = Layer.succeed(
  ConcertSource,
  ConcertSource.of({
    name: "test",
    demo: false,
    scanArea: () => Effect.succeed([]),
    findCandidates: () => Effect.succeed([]),
    validateAttraction: () => Effect.succeed(true),
    rateLimitAvailable: () => null,
  }),
)

const TestLive = ShowQuery.layer.pipe(
  Layer.provideMerge(Store.layer.pipe(Layer.provideMerge(makeDbLive(":memory:")))),
  Layer.provideMerge(SourceLive),
)

const runtime = ManagedRuntime.make(TestLive)
const run = <A, E>(effect: Effect.Effect<A, E, any>) => runtime.runPromise(effect)

const pending: any[] = []

const storeEvent = async (
  id: string,
  overrides: Partial<{
    title: string
    localDate: string
    status: string
    latitude: number | null
    longitude: number | null
    festival: boolean
    attraction: string
    venue: string
    city: string
  }> = {},
) => {
  const input = { id, ...overrides }
  const store = await run(Effect.flatMap(Store, (s) => Effect.succeed(s)))
  pending.push({
          id: input.id,
          source: "test",
          sourceEventId: input.id,
          title: input.title ?? input.id,
          startAt: `${input.localDate ?? "2027-02-01"}T20:00:00Z`,
          localDate: input.localDate ?? "2027-02-01",
          localTime: "20:00",
          timezone: "Europe/Berlin",
          status: input.status ?? "onsale",
          venueName: input.venue ?? "Venue",
          venueCity: input.city ?? "Cologne",
          venueCountry: "DE",
          venueLat: input.latitude === undefined ? 50.94 : input.latitude,
          venueLon: input.longitude === undefined ? 6.96 : input.longitude,
          ticketUrl: null,
          isFestival: input.festival ?? false,
          dedupeKey: `${input.id}-key`,
          attractions: [{ attractionId: input.attraction ?? "tm1", name: "Bicep" }],
          scanCenterLat: 50.9375,
          scanCenterLon: 6.9603,
    scanRadiusKm: 100,
  })
  await run(
    store.upsertEvents(pending, {
      from: "2027-01-01",
      to: "2027-12-31",
      startedAt: "2026-01-01T00:00:00.000Z",
    }),
  )
}

beforeEach(async () => {
  pending.length = 0
  await run(Effect.flatMap(Store, (store) => store.reset))
  await run(
    Effect.flatMap(Store, (store) =>
      store.syncLibrary(
        [{ id: "sp1", name: "Bicep", imageUrl: null, sources: [{ kind: "liked", sourceId: "" }] }],
        [],
      ),
    ),
  )
  await run(
    Effect.flatMap(Store, (store) =>
      store.upsertDecision(
        { spotifyArtistId: "sp1", status: "approved", attractionId: "tm1", decidedBy: "user" },
        1,
      ),
    ),
  )
})
afterAll(() => runtime.dispose())

describe("ShowQuery", () => {
  it("filters by distance, status, festival and search", async () => {
    await storeEvent("cologne", { title: "Cologne show" })
    await storeEvent("dusseldorf", {
      title: "Düsseldorf show",
      latitude: 51.2277,
      longitude: 6.7735,
      city: "Düsseldorf",
    })
    await storeEvent("no-coords", { latitude: null, longitude: null })
    await storeEvent("cancelled", { status: "cancelled" })
    await storeEvent("festival", { festival: true, title: "Festival" })
    await storeEvent("unmatched", { attraction: "tm-other" })

    const all = await run(
      Effect.flatMap(ShowQuery, (query) =>
        query.list({ from: "2027-01-01", to: "2027-12-31", maxDistanceKm: 100 }),
      ),
    )
    expect(all.shows.map((show) => show.id).sort()).toEqual(["cologne", "dusseldorf", "festival"])
    expect(all.meta.hiddenNoVenue).toBe(1)

    const near = await run(
      Effect.flatMap(ShowQuery, (query) =>
        query.list({ from: "2027-01-01", to: "2027-12-31", maxDistanceKm: 10 }),
      ),
    )
    expect(near.shows.map((show) => show.id).sort()).toEqual(["cologne", "festival"])

    const withCancelled = await run(
      Effect.flatMap(ShowQuery, (query) =>
        query.list({ from: "2027-01-01", to: "2027-12-31", includeCancelled: true }),
      ),
    )
    expect(withCancelled.shows.some((show) => show.id === "cancelled")).toBe(true)

    const noFestivals = await run(
      Effect.flatMap(ShowQuery, (query) =>
        query.list({ from: "2027-01-01", to: "2027-12-31", includeFestivals: false }),
      ),
    )
    expect(noFestivals.shows.some((show) => show.id === "festival")).toBe(false)

    const searched = await run(
      Effect.flatMap(ShowQuery, (query) =>
        query.list({ from: "2027-01-01", to: "2027-12-31", search: "düsseldorf" }),
      ),
    )
    expect(searched.shows.map((show) => show.id)).toEqual(["dusseldorf"])
  })
})
