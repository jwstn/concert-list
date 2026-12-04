import { createHash } from "node:crypto"
import type { EventInput } from "../db/Store.ts"
import type { SourceEvent } from "../source/ConcertSource.ts"

export const eventId = (source: string, sourceEventId: string): string =>
  createHash("sha256").update(`${source}:${sourceEventId}`).digest("hex")

export const toEventInput = (
  source: string,
  center: { readonly latitude: number; readonly longitude: number },
  radiusKm: number,
  event: SourceEvent,
): EventInput => ({
  id: eventId(source, event.sourceEventId),
  source,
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
  scanCenterLat: center.latitude,
  scanCenterLon: center.longitude,
  scanRadiusKm: radiusKm,
})
