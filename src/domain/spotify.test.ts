import { describe, expect, it } from "vitest"
import { spotifyArtistUrl } from "./spotify.ts"

describe("spotifyArtistUrl", () => {
  it("links a real 22-character artist id", () => {
    expect(spotifyArtistUrl("0OdUWJ0sBjDrqHygGUXeCF")).toBe(
      "https://open.spotify.com/artist/0OdUWJ0sBjDrqHygGUXeCF",
    )
  })

  it("does not link demo or malformed ids", () => {
    expect(spotifyArtistUrl("demo-artist-bicep")).toBeNull()
    expect(spotifyArtistUrl("")).toBeNull()
    expect(spotifyArtistUrl("short")).toBeNull()
  })
})
