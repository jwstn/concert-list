const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz"

/**
 * Standard geohash encoding. Ticketmaster's `geoPoint` takes this form.
 */
export const encodeGeohash = (latitude: number, longitude: number, precision = 12): string => {
  let latMin = -90
  let latMax = 90
  let lonMin = -180
  let lonMax = 180
  let hash = ""
  let bits = 0
  let bit = 0
  let even = true

  while (hash.length < precision) {
    if (even) {
      const mid = (lonMin + lonMax) / 2
      if (longitude >= mid) {
        bit = (bit << 1) | 1
        lonMin = mid
      } else {
        bit = bit << 1
        lonMax = mid
      }
    } else {
      const mid = (latMin + latMax) / 2
      if (latitude >= mid) {
        bit = (bit << 1) | 1
        latMin = mid
      } else {
        bit = bit << 1
        latMax = mid
      }
    }
    even = !even
    bits += 1
    if (bits === 5) {
      hash += BASE32[bit]!
      bits = 0
      bit = 0
    }
  }

  return hash
}
