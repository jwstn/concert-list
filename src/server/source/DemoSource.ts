import { Context, Effect, Layer } from "effect"
import { normalizeName } from "../../domain/normalize.ts"
import { zonedDateTimeToIso } from "../../domain/zoned.ts"
import { SourceError } from "../errors.ts"
import type { ScanInput, SourceCandidate, SourceEvent } from "./ConcertSource.ts"

interface DemoShow {
  readonly attractionId: string
  readonly artist: string
  readonly title: string
  readonly venue: string
  readonly city: string
  readonly latitude: number
  readonly longitude: number
  readonly daysFromNow: number
  readonly time: string
  readonly status?: SourceEvent["status"]
  readonly festival?: boolean
  readonly support?: ReadonlyArray<{ readonly attractionId: string; readonly name: string }>
}

const shows: ReadonlyArray<DemoShow> = [
  {
    attractionId: "demo-bicep",
    artist: "Bicep",
    title: "Bicep (Live)",
    venue: "Bootshaus",
    city: "Cologne",
    latitude: 50.9606,
    longitude: 6.9548,
    daysFromNow: 18,
    time: "23:00",
  },
  {
    attractionId: "demo-moderat",
    artist: "Moderat",
    title: "Moderat",
    venue: "Palladium",
    city: "Cologne",
    latitude: 50.9494,
    longitude: 6.9418,
    daysFromNow: 34,
    time: "20:00",
  },
  {
    attractionId: "demo-die-aerzte",
    artist: "Die Ärzte",
    title: "Die Ärzte — Live 2027",
    venue: "Lanxess Arena",
    city: "Cologne",
    latitude: 50.9383,
    longitude: 6.983,
    daysFromNow: 61,
    time: "19:30",
  },
  {
    attractionId: "demo-kafvka",
    artist: "Kafvka",
    title: "Kafvka",
    venue: "Die Kantine",
    city: "Cologne",
    latitude: 50.9747,
    longitude: 6.8974,
    daysFromNow: 9,
    time: "20:00",
  },
  {
    attractionId: "demo-slander",
    artist: "SLANDER",
    title: "SLANDER",
    venue: "Bootshaus",
    city: "Cologne",
    latitude: 50.9606,
    longitude: 6.9548,
    daysFromNow: 47,
    time: "22:00",
  },
  {
    attractionId: "demo-royksopp",
    artist: "Röyksopp",
    title: "Röyksopp",
    venue: "Mitsubishi Electric Halle",
    city: "Düsseldorf",
    latitude: 51.1976,
    longitude: 6.8123,
    daysFromNow: 75,
    time: "20:00",
  },
  {
    attractionId: "demo-bonobo",
    artist: "Bonobo",
    title: "Bonobo (DJ set)",
    venue: "E-Werk",
    city: "Cologne",
    latitude: 50.9326,
    longitude: 6.9507,
    daysFromNow: 26,
    time: "21:00",
  },
  {
    attractionId: "demo-the-blaze",
    artist: "The Blaze",
    title: "The Blaze",
    venue: "Tanzbrunnen",
    city: "Cologne",
    latitude: 50.9289,
    longitude: 6.9724,
    daysFromNow: 102,
    time: "21:00",
    status: "postponed",
  },
  {
    attractionId: "demo-hvob",
    artist: "HVOB",
    title: "HVOB",
    venue: "Harmonie",
    city: "Bonn",
    latitude: 50.7295,
    longitude: 7.0999,
    daysFromNow: 53,
    time: "20:00",
  },
  {
    attractionId: "demo-extrawelt",
    artist: "Extrawelt",
    title: "Extrawelt",
    venue: "Turbinenhalle",
    city: "Oberhausen",
    latitude: 51.4757,
    longitude: 6.8512,
    daysFromNow: 88,
    time: "22:00",
  },
  {
    attractionId: "demo-festival",
    artist: "Various",
    title: "Cologne Electronic Festival",
    venue: "Messe Köln",
    city: "Cologne",
    latitude: 50.9466,
    longitude: 6.9833,
    daysFromNow: 120,
    time: "14:00",
    festival: true,
    support: [
      { attractionId: "demo-bicep", name: "Bicep" },
      { attractionId: "demo-hvob", name: "HVOB" },
    ],
  },
  {
    attractionId: "demo-cancelled",
    artist: "Moderat",
    title: "Moderat — cancelled date",
    venue: "Gloria",
    city: "Cologne",
    latitude: 50.9373,
    longitude: 6.9341,
    daysFromNow: 5,
    time: "20:00",
    status: "cancelled",
  },
]

const isoDate = (daysFromNow: number): string =>
  new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10)

const normalizeVenue = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()

const buildEvents = (input: ScanInput): ReadonlyArray<SourceEvent> =>
  shows
    .filter((show) => show.daysFromNow >= 0)
    .filter((show) => {
      const date = isoDate(show.daysFromNow)
      return date >= input.from && date <= input.to
    })
    .map((show) => {
      const localDate = isoDate(show.daysFromNow)
      const attractions = [
        { attractionId: show.attractionId, name: show.artist },
        ...(show.support ?? []),
      ]
      const headliner = attractions[0]?.attractionId ?? normalizeVenue(show.title)
      return {
        sourceEventId: `demo-${show.attractionId}-${show.daysFromNow}`,
        title: show.title,
        startAt: zonedDateTimeToIso(localDate, show.time),
        localDate,
        localTime: show.time,
        timezone: "Europe/Berlin",
        status: show.status ?? "onsale",
        venueName: show.venue,
        venueCity: show.city,
        venueCountry: "DE",
        venueLat: show.latitude,
        venueLon: show.longitude,
        ticketUrl: `https://example.test/tickets/${show.attractionId}`,
        isFestival: show.festival === true,
        attractions,
        dedupeKey: `${normalizeVenue(show.venue)}|${localDate}|${headliner}`,
      }
    })

const candidateNames = new Map<string, { attractionId: string; name: string }>()
for (const show of shows) {
  candidateNames.set(normalizeName(show.artist), {
    attractionId: show.attractionId,
    name: show.artist,
  })
}

export class DemoSource extends Context.Service<
  DemoSource,
  {
    readonly name: string
    readonly demo: boolean
    readonly scan: (input: ScanInput) => Effect.Effect<ReadonlyArray<SourceEvent>, SourceError>
    readonly candidates: (artistName: string) => Effect.Effect<ReadonlyArray<SourceCandidate>, SourceError>
    readonly validate: (attractionId: string) => Effect.Effect<boolean, SourceError>
    readonly rateLimitAvailable: () => number | null
  }
>()("concert-list/DemoSource") {
  static readonly layer = Layer.succeed(
    DemoSource,
    DemoSource.of({
      name: "demo",
      demo: true,
      scan: (input) => Effect.succeed(buildEvents(input)),
      candidates: (artistName) => {
        const normalized = normalizeName(artistName)
        const exact = candidateNames.get(normalized)
        if (exact !== undefined) return Effect.succeed([exact])
        const partial = [...candidateNames.entries()]
          .filter(([key]) => key.includes(normalized) || normalized.includes(key))
          .map(([, value]) => value)
        return Effect.succeed(partial)
      },
      validate: (attractionId) =>
        Effect.succeed([...candidateNames.values()].some((entry) => entry.attractionId === attractionId)),
      rateLimitAvailable: () => null,
    }),
  )
}
