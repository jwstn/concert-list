const SPOTIFY_ARTIST_ID = /^[A-Za-z0-9]{22}$/

/**
 * Spotify artist ids are 22 base62 characters. Demo and fixture ids are not,
 * so they deliberately produce no link.
 */
export const spotifyArtistUrl = (artistId: string): string | null =>
  SPOTIFY_ARTIST_ID.test(artistId) ? `https://open.spotify.com/artist/${artistId}` : null
