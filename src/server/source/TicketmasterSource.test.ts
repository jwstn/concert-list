import { describe, expect, it } from "vitest"
import { parseTicketmasterEvent } from "./TicketmasterSource.ts"

describe("parseTicketmasterEvent", () => {
  it("maps a complete event", () => {
    const parsed = parseTicketmasterEvent({
      id: "G5v0Z9Yqk",
      name: "Bicep (Live)",
      url: "https://www.ticketmaster.de/event/1",
      dates: {
        start: { localDate: "2027-02-01", localTime: "20:00:00", dateTime: "2027-02-01T19:00:00Z" },
        timezone: "Europe/Berlin",
        status: { code: "onsale" },
      },
      classifications: [{ segment: { name: "Music" }, genre: { name: "Dance/Electronic" } }],
      _embedded: {
        venues: [
          {
            name: "Bootshaus",
            city: { name: "Cologne" },
            country: { countryCode: "DE" },
            location: { latitude: "50.9606", longitude: "6.9548" },
          },
        ],
        attractions: [{ id: "K8vZ917KAA7", name: "Bicep" }],
      },
    })

    expect(parsed?.localDate).toBe("2027-02-01")
    expect(parsed?.localTime).toBe("20:00")
    expect(parsed?.venueCity).toBe("Cologne")
    expect(parsed?.venueLat).toBeCloseTo(50.9606)
    expect(parsed?.attractions[0]?.attractionId).toBe("K8vZ917KAA7")
    expect(parsed?.dedupeKey).toContain("bootshaus|2027-02-01|K8vZ917KAA7")
  })

  it("keeps missing coordinates null and detects a festival", () => {
    const parsed = parseTicketmasterEvent({
      id: "1",
      name: "Cologne Electronic Festival",
      dates: { start: { localDate: "2027-06-01" }, status: { code: "postponed" } },
      _embedded: { venues: [{ name: "Messe" }], attractions: [] },
    })
    expect(parsed?.venueLat).toBeNull()
    expect(parsed?.isFestival).toBe(true)
    expect(parsed?.status).toBe("postponed")
    expect(parsed?.localTime).toBeNull()
  })

  it("rejects events with no date", () => {
    expect(parseTicketmasterEvent({ id: "1", name: "x", dates: { start: {} } })).toBeNull()
  })
})
