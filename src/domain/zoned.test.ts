import { describe, expect, it } from "vitest"
import { localTimeFromIso, zonedDateTimeToIso } from "./zoned.ts"

describe("zoned time", () => {
  it("converts winter and summer Berlin wall time", () => {
    expect(zonedDateTimeToIso("2027-01-15", "20:00")).toBe("2027-01-15T19:00:00.000Z")
    expect(zonedDateTimeToIso("2027-07-15", "20:00")).toBe("2027-07-15T18:00:00.000Z")
  })

  it("reads the local clock back", () => {
    expect(localTimeFromIso("2027-07-15T18:00:00.000Z")).toBe("20:00")
    expect(localTimeFromIso("2027-01-15T19:00:00.000Z")).toBe("20:00")
  })
})
