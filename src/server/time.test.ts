import { describe, expect, it } from "vitest"
import { addDays, addMonths, monthBuckets, todayInBerlin } from "./time.ts"

describe("time helpers", () => {
  it("adds months across a year boundary", () => {
    expect(addMonths("2026-12-04", 3)).toBe("2027-03-04")
    expect(addMonths("2027-01-31", 1)).toBe("2027-03-03")
  })

  it("adds days across a month boundary", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01")
  })

  it("splits a window into calendar months", () => {
    const buckets = monthBuckets("2026-11-15", "2027-02-10")
    expect(buckets[0]).toEqual({ from: "2026-11-15", to: "2026-11-30" })
    expect(buckets[1]).toEqual({ from: "2026-12-01", to: "2026-12-31" })
    expect(buckets[buckets.length - 1]).toEqual({ from: "2027-02-01", to: "2027-02-10" })
  })

  it("returns a Berlin date", () => {
    expect(todayInBerlin()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
