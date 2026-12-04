import { Effect, Layer, ManagedRuntime } from "effect"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { Settings } from "../../domain/Settings.ts"
import { makeDbLive } from "./Db.ts"
import { Store } from "./Store.ts"

const TestLive = Store.layer.pipe(Layer.provideMerge(makeDbLive(":memory:")))

const runtime = ManagedRuntime.make(TestLive)
const run = <A, E>(effect: Effect.Effect<A, E, Store>) => runtime.runPromise(effect)

beforeEach(() => run(Effect.flatMap(Store, (store) => store.reset)))
afterAll(() => runtime.dispose())

describe("Store", () => {
  it("starts with Cologne and 100 km", async () => {
    const settings = await run(Effect.flatMap(Store, (store) => store.getSettings))
    expect(settings.cityId).toBe("cologne")
    expect(settings.radiusKm).toBe(100)
  })

  it("round-trips settings", async () => {
    const saved = await run(
      Effect.flatMap(Store, (store) =>
        store.putSettings(new Settings({ cityId: "bonn", radiusKm: 60 })),
      ),
    )
    expect(saved.cityId).toBe("bonn")
    const loaded = await run(Effect.flatMap(Store, (store) => store.getSettings))
    expect(loaded.radiusKm).toBe(60)
  })

  it("stores artists, sources, candidates and decisions", async () => {
    await run(
      Effect.flatMap(Store, (store) =>
        store.syncLibrary(
          [
            {
              id: "sp1",
              name: "Die Ärzte",
              imageUrl: null,
              sources: [{ kind: "liked", sourceId: "" }],
            },
          ],
          [{ id: "pl1", name: "A followed list", ownerName: "Someone", snapshotId: "s1" }],
        ),
      ),
    )

    const artists = await run(Effect.flatMap(Store, (store) => store.listArtists))
    expect(artists[0]?.name).toBe("Die Ärzte")
    expect(artists[0]?.sources).toEqual(["liked"])

    const unreadable = await run(Effect.flatMap(Store, (store) => store.listUnreadable))
    expect(unreadable[0]?.name).toBe("A followed list")

    await run(
      Effect.flatMap(Store, (store) =>
        store.replaceCandidates("sp1", [
          { attractionId: "tm1", name: "Die Arzte", score: 1, upcomingCount: 2, sampleShows: [] },
        ]),
      ),
    )
    const candidates = await run(Effect.flatMap(Store, (store) => store.listCandidates("sp1")))
    expect(candidates[0]?.attractionId).toBe("tm1")

    await run(
      Effect.flatMap(Store, (store) =>
        store.upsertDecision(
          { spotifyArtistId: "sp1", status: "approved", attractionId: "tm1", decidedBy: "user" },
          1,
        ),
      ),
    )
    const decision = await run(Effect.flatMap(Store, (store) => store.getDecision("sp1")))
    expect(decision?.status).toBe("approved")
    expect(await run(Effect.flatMap(Store, (store) => store.pendingReviewCount))).toBe(0)
  })

  it("queries matched events", async () => {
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
          { spotifyArtistId: "sp1", status: "auto", attractionId: "tm1", decidedBy: "auto" },
          1,
        ),
      ),
    )
    const result = await run(
      Effect.flatMap(Store, (store) =>
        store.upsertEvents(
          [
            {
              id: "e1",
              source: "ticketmaster",
              sourceEventId: "tm-e1",
              title: "Bicep Live",
              startAt: "2027-02-01T20:00:00Z",
              localDate: "2027-02-01",
              localTime: "21:00",
              timezone: "Europe/Berlin",
              status: "onsale",
              venueName: "Bootshaus",
              venueCity: "Cologne",
              venueCountry: "DE",
              venueLat: 50.96,
              venueLon: 6.95,
              ticketUrl: "https://example.test/t",
              isFestival: false,
              dedupeKey: "bootshaus|2027-02-01|tm1",
              attractions: [{ attractionId: "tm1", name: "Bicep" }],
              scanCenterLat: 50.9375,
              scanCenterLon: 6.9603,
              scanRadiusKm: 100,
            },
          ],
          { from: "2027-01-01", to: "2027-12-31", startedAt: "2026-12-04T00:00:00.000Z" },
        ),
      ),
    )
    expect(result.added).toBe(1)

    const rows = await run(
      Effect.flatMap(Store, (store) => store.queryShowRows("2027-01-01", "2027-12-31")),
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]?.spotify_artist_name).toBe("Bicep")
  })
})
