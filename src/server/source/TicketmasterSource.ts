import { Context, Effect, Layer } from "effect"
import { HttpClient } from "effect/http"
import { encodeGeohash } from "../../domain/geohash.ts"
import { nameVariants } from "../../domain/normalize.ts"
import { localTimeFromIso, zonedDateTimeToIso } from "../../domain/zoned.ts"
import { env, hasTicketmaster } from "../config.ts"
import { SourceError } from "../errors.ts"
import { DemoSource } from "./DemoSource.ts"
import type { ScanInput, SourceCandidate, SourceEvent } from "./ConcertSource.ts"
import { monthBuckets } from "../time.ts"
import { ConcertSource } from "./ConcertSource.ts"

const BASE = "https://app.ticketmaster.com/discovery/v2"
const PAGE_SIZE = 200
const MAX_PAGES = 5

interface TicketmasterClassification {
  readonly segment?: { readonly name?: string }
  readonly genre?: { readonly name?: string }
  readonly subGenre?: { readonly name?: string }
}

interface TicketmasterEvent {
  readonly id: string
  readonly name: string
  readonly url?: string
  readonly dates?: {
    readonly start?: {
      readonly localDate?: string
      readonly localTime?: string
      readonly dateTime?: string
    }
    readonly timezone?: string
    readonly status?: { readonly code?: string }
  }
  readonly classifications?: ReadonlyArray<TicketmasterClassification>
  readonly _embedded?: {
    readonly venues?: ReadonlyArray<{
      readonly name?: string
      readonly city?: { readonly name?: string }
      readonly country?: { readonly countryCode?: string }
      readonly location?: { readonly latitude?: string; readonly longitude?: string }
    }>
    readonly attractions?: ReadonlyArray<{ readonly id?: string; readonly name?: string }>
  }
}

interface EventsPage {
  readonly _embedded?: { readonly events?: ReadonlyArray<TicketmasterEvent> }
  readonly page?: {
    readonly size?: number
    readonly totalElements?: number
    readonly totalPages?: number
    readonly number?: number
  }
}

interface AttractionsPage {
  readonly _embedded?: {
    readonly attractions?: ReadonlyArray<{
      readonly id?: string
      readonly name?: string
      readonly classifications?: ReadonlyArray<TicketmasterClassification>
    }>
  }
}

const mapStatus = (code: string | undefined): SourceEvent["status"] => {
  switch (code) {
    case "onsale":
    case "offsale":
    case "cancelled":
    case "postponed":
    case "rescheduled":
      return code
    default:
      return "unknown"
  }
}

const isMusic = (classifications: ReadonlyArray<TicketmasterClassification> | undefined): boolean => {
  if (classifications === undefined || classifications.length === 0) return true
  return classifications.some((entry) => entry.segment?.name === "Music")
}

const isFestival = (event: TicketmasterEvent): boolean => {
  if (/\bfestival\b/i.test(event.name)) return true
  return (event.classifications ?? []).some(
    (entry) =>
      /\bfestival\b/i.test(entry.genre?.name ?? "") ||
      /\bfestival\b/i.test(entry.subGenre?.name ?? ""),
  )
}

const normalizeVenue = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()

export const parseTicketmasterEvent = (event: TicketmasterEvent): SourceEvent | null => {
  const start = event.dates?.start
  const venue = event._embedded?.venues?.[0]
  if (event.id === undefined || start?.localDate === undefined || venue?.name === undefined) {
    return null
  }
  const attractions = (event._embedded?.attractions ?? [])
    .filter((entry): entry is { id: string; name: string } =>
      typeof entry.id === "string" && typeof entry.name === "string" && entry.id !== "" && entry.name !== "",
    )
    .map((entry) => ({ attractionId: entry.id, name: entry.name }))

  const localTimeRaw = start.localTime
  const localTime =
    typeof localTimeRaw === "string" && localTimeRaw.length >= 5
      ? localTimeRaw.slice(0, 5)
      : start.dateTime === undefined
        ? null
        : localTimeFromIso(start.dateTime)

  const startAt =
    start.dateTime ??
    zonedDateTimeToIso(start.localDate, localTime ?? "20:00", event.dates?.timezone ?? "Europe/Berlin")
  const headliner = attractions[0]?.attractionId ?? normalizeVenue(event.name)

  return {
    sourceEventId: event.id,
    title: event.name,
    startAt,
    localDate: start.localDate,
    localTime,
    timezone: event.dates?.timezone ?? "Europe/Berlin",
    status: mapStatus(event.dates?.status?.code),
    venueName: venue.name,
    venueCity: venue.city?.name ?? null,
    venueCountry: venue.country?.countryCode ?? null,
    venueLat: venue.location?.latitude === undefined ? null : Number(venue.location.latitude),
    venueLon: venue.location?.longitude === undefined ? null : Number(venue.location.longitude),
    ticketUrl: event.url ?? null,
    isFestival: isFestival(event),
    dedupeKey: `${normalizeVenue(venue.name)}|${start.localDate}|${headliner}`,
    attractions,
  }
}

export class TicketmasterSource extends Context.Service<
  TicketmasterSource,
  {
    readonly scan: (input: ScanInput) => Effect.Effect<ReadonlyArray<SourceEvent>, SourceError>
    readonly candidates: (artistName: string) => Effect.Effect<ReadonlyArray<SourceCandidate>, SourceError>
    readonly validate: (attractionId: string) => Effect.Effect<boolean, SourceError>
    readonly rateLimitAvailable: () => number | null
  }
>()("concert-list/TicketmasterSource") {
  static readonly layer = Layer.effect(
    TicketmasterSource,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      let rateLimitAvailable: number | null = null

      const getJson = <T>(
        path: string,
        params: Record<string, string | number>,
        attempt = 0,
      ): Effect.Effect<T, SourceError> =>
        Effect.gen(function* () {
          const response = yield* http
            .get(`${BASE}${path}`, { urlParams: params })
            .pipe(Effect.mapError((cause) => new SourceError(`Ticketmaster request failed: ${String(cause)}`)))
          const header = response.headers["rate-limit-available"]
          if (header !== undefined) {
            const parsed = Number(header)
            if (Number.isFinite(parsed)) rateLimitAvailable = parsed
          }
          if (response.status === 429) {
            if (attempt >= 2) {
              return yield* Effect.fail(new SourceError("Ticketmaster rate limit persisted", 429))
            }
            const retryAfter = Number(response.headers["retry-after"] ?? "1")
            yield* Effect.sleep(`${Math.min(Math.max(retryAfter, 1), 10) * 1000} millis`)
            return yield* getJson<T>(path, params, attempt + 1)
          }
          if (response.status < 200 || response.status >= 300) {
            const text = yield* response.text.pipe(Effect.catch(() => Effect.succeed("")))
            return yield* Effect.fail(
              new SourceError(`Ticketmaster ${response.status} on ${path}: ${text.slice(0, 200)}`, response.status),
            )
          }
          const json = yield* response.json.pipe(
            Effect.mapError((cause) => new SourceError(`Unreadable Ticketmaster response: ${String(cause)}`)),
          )
          return json as T
        })

      const dedupeEvents = (events: ReadonlyArray<SourceEvent>) => {
        const unique = new Map<string, SourceEvent>()
        for (const event of events) unique.set(event.sourceEventId, event)
        return [...unique.values()]
      }

      const fetchPage = (input: ScanInput, page: number) =>
        getJson<EventsPage>("/events.json", {
          apikey: env.ticketmasterApiKey,
          geoPoint: encodeGeohash(input.center.latitude, input.center.longitude),
          radius: input.radiusKm,
          unit: "km",
          classificationName: "music",
          startDateTime: `${input.from}T00:00:00Z`,
          endDateTime: `${input.to}T23:59:59Z`,
          size: PAGE_SIZE,
          page,
          sort: "date,asc",
        })

      const scanWindow = (
        input: ScanInput,
        allowSplit = true,
      ): Effect.Effect<ReadonlyArray<SourceEvent>, SourceError> =>
        Effect.gen(function* () {
          const first = yield* fetchPage(input, 0)
          const totalElements = first.page?.totalElements ?? 0

          if (allowSplit && totalElements > 1000) {
            const buckets = monthBuckets(input.from, input.to)
            if (buckets.length <= 1) {
              return yield* Effect.fail(
                new SourceError("More than 1,000 Ticketmaster events in a single month; narrow the area"),
              )
            }
            const chunks: SourceEvent[] = []
            for (const bucket of buckets) {
              const part = yield* scanWindow({ ...input, ...bucket }, false)
              chunks.push(...part)
            }
            return dedupeEvents(chunks)
          }

          if (!allowSplit && totalElements > 1000) {
            return yield* Effect.fail(
              new SourceError("More than 1,000 Ticketmaster events in one month; narrow the area"),
            )
          }

          const events: SourceEvent[] = []
          let body = first
          let page = 0
          const totalPages = body.page?.totalPages ?? 1
          while (page < totalPages && page < MAX_PAGES) {
            for (const raw of body._embedded?.events ?? []) {
              const parsed = parseTicketmasterEvent(raw)
              if (parsed !== null) events.push(parsed)
            }
            page += 1
            if (page >= totalPages || page >= MAX_PAGES) break
            yield* Effect.sleep("500 millis")
            body = yield* fetchPage(input, page)
          }
          return dedupeEvents(events)
        })

      const scan = (input: ScanInput) =>
        Effect.gen(function* () {
          if (env.ticketmasterApiKey.trim() === "") {
            return yield* Effect.fail(new SourceError("TICKETMASTER_API_KEY is not configured"))
          }
          return yield* scanWindow(input)
        })

      const candidates = (artistName: string) =>
        Effect.gen(function* () {
          if (env.ticketmasterApiKey.trim() === "") {
            return yield* Effect.fail(new SourceError("TICKETMASTER_API_KEY is not configured"))
          }
          const byId = new Map<string, SourceCandidate>()
          for (const variant of nameVariants(artistName)) {
            const body = yield* getJson<AttractionsPage>("/attractions.json", {
              apikey: env.ticketmasterApiKey,
              keyword: variant,
              size: 20,
            })
            for (const entry of body._embedded?.attractions ?? []) {
              if (entry.id === undefined || entry.name === undefined) continue
              if (!isMusic(entry.classifications)) continue
              byId.set(entry.id, { attractionId: entry.id, name: entry.name })
            }
            yield* Effect.sleep("500 millis")
          }
          return [...byId.values()]
        })

      const validate = (attractionId: string) =>
        Effect.gen(function* () {
          if (env.ticketmasterApiKey.trim() === "") return false
          const response = yield* http
            .get(`${BASE}/attractions/${encodeURIComponent(attractionId)}.json`, {
              urlParams: { apikey: env.ticketmasterApiKey },
            })
            .pipe(Effect.mapError((cause) => new SourceError(String(cause))))
          return response.status >= 200 && response.status < 300
        })

      return TicketmasterSource.of({
        scan,
        candidates,
        validate,
        rateLimitAvailable: () => rateLimitAvailable,
      })
    }),
  )
}

export const makeConcertSourceLayer = Layer.effect(
  ConcertSource,
  Effect.gen(function* () {
    if (!hasTicketmaster()) {
      const demo = yield* DemoSource
      return ConcertSource.of({
        name: demo.name,
        demo: demo.demo,
        scanArea: demo.scan,
        findCandidates: demo.candidates,
        validateAttraction: demo.validate,
        rateLimitAvailable: demo.rateLimitAvailable,
      })
    }
    const ticketmaster = yield* TicketmasterSource
    return ConcertSource.of({
      name: "ticketmaster",
      demo: false,
      scanArea: ticketmaster.scan,
      findCandidates: ticketmaster.candidates,
      validateAttraction: ticketmaster.validate,
      rateLimitAvailable: ticketmaster.rateLimitAvailable,
    })
  }),
).pipe(Layer.provide(Layer.mergeAll(DemoSource.layer, TicketmasterSource.layer)))
