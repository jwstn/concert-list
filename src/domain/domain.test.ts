import { describe, expect, it } from "vitest"
import { DEFAULT_CITY_ID, cities, findCity, searchCities } from "./cities.ts"
import { haversineKm } from "./distance.ts"
import { encodeGeohash } from "./geohash.ts"
import { isTributeName, nameVariants, normalizeName, similarityScore } from "./normalize.ts"

describe("normalizeName", () => {
  it("strips diacritics and leading articles", () => {
    expect(normalizeName("Die Ärzte")).toBe("die arzte")
    expect(normalizeName("The Beatles")).toBe("beatles")
  })

  it("normalizes ampersands and credit tails", () => {
    expect(normalizeName("Simon & Garfunkel")).toBe("simon and garfunkel")
    expect(normalizeName("Bicep feat. Clara")).toBe("bicep")
    expect(normalizeName("Moderat ft. Someone")).toBe("moderat")
  })

  it("produces stable variants", () => {
    const variants = nameVariants("Röyksopp (Live)")
    expect(variants).toContain("royksopp")
    expect(nameVariants("Die Ärzte")).toContain("die arzte")
  })
})

describe("similarityScore", () => {
  it("treats ASCII and diacritic spellings as equal", () => {
    expect(similarityScore("Die Ärzte", "Die Arzte")).toBe(1)
  })

  it("scores containment below equality", () => {
    expect(similarityScore("Slander", "Slander Live")).toBe(0.85)
  })

  it("returns zero for unrelated names", () => {
    expect(similarityScore("Bicep", "Kafvka")).toBe(0)
  })

  it("detects tribute names", () => {
    expect(isTributeName("The Beatles Tribute Band")).toBe(true)
    expect(isTributeName("Kafvka")).toBe(false)
  })
})

describe("encodeGeohash", () => {
  it("encodes Cologne", () => {
    expect(encodeGeohash(50.9375, 6.9603)).toMatch(/^u1hcy/)
  })
})

describe("haversineKm", () => {
  it("measures Cologne to Düsseldorf", () => {
    const distance = haversineKm(
      { latitude: 50.9375, longitude: 6.9603 },
      { latitude: 51.2277, longitude: 6.7735 },
    )
    expect(distance).toBeGreaterThan(32)
    expect(distance).toBeLessThan(37)
  })
})

describe("cities", () => {
  it("has a default city and unique ids", () => {
    expect(findCity(DEFAULT_CITY_ID)?.name).toBe("Cologne")
    expect(new Set(cities.map((city) => city.id)).size).toBe(cities.length)
  })

  it("searches locally", () => {
    expect(searchCities("düss")[0]?.id).toBe("duesseldorf")
    expect(searchCities("duss")[0]).toBeUndefined()
  })
})
