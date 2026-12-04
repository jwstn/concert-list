import { describe, expect, it } from "vitest"
import { addDays, addMonths, todayInBerlin } from "./time.ts"

describe("time helpers", () => {
  it("adds months across a year boundary", () => {
    expect(addMonths("2026-12-04", 3)).toBe("2027-03-04")
    expect(addMonths("2027-01-31", 1)).toBe("2027-03-03")
  })

  it("adds days across a month boundary", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01")
  })

  it("returns a Berlin date", () => {
    expect(todayInBerlin()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
