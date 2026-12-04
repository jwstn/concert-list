import { Context } from "effect"
import type { SourceError } from "../errors.ts"

export interface SourceAttraction {
  readonly attractionId: string
  readonly name: string
}

export interface SourceEvent {
  readonly sourceEventId: string
  readonly title: string
  readonly startAt: string
  readonly localDate: string
  readonly localTime: string | null
  readonly timezone: string
  readonly status: "onsale" | "offsale" | "cancelled" | "postponed" | "rescheduled" | "unknown"
  readonly venueName: string
  readonly venueCity: string | null
  readonly venueCountry: string | null
  readonly venueLat: number | null
  readonly venueLon: number | null
  readonly ticketUrl: string | null
  readonly isFestival: boolean
  readonly dedupeKey: string
  readonly attractions: ReadonlyArray<SourceAttraction>
}

export interface ScanInput {
  readonly center: { readonly latitude: number; readonly longitude: number }
  readonly radiusKm: number
  readonly from: string
  readonly to: string
}

export interface SourceCandidate {
  readonly attractionId: string
  readonly name: string
}

export interface ConcertSourceShape {
  readonly name: string
  readonly demo: boolean
  readonly scanArea: (input: ScanInput) => import("effect").Effect.Effect<ReadonlyArray<SourceEvent>, SourceError>
  readonly findCandidates: (artistName: string) => import("effect").Effect.Effect<ReadonlyArray<SourceCandidate>, SourceError>
  readonly validateAttraction: (attractionId: string) => import("effect").Effect.Effect<boolean, SourceError>
  readonly rateLimitAvailable: () => number | null
}

export class ConcertSource extends Context.Service<ConcertSource, ConcertSourceShape>()(
  "concert-list/ConcertSource",
) {}
