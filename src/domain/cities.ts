export interface City {
  readonly id: string
  readonly name: string
  readonly country: string
  readonly region: string | null
  readonly latitude: number
  readonly longitude: number
}

export const DEFAULT_CITY_ID = "cologne"

export const cities: ReadonlyArray<City> = [
  { id: "cologne", name: "Cologne", country: "DE", region: "NRW", latitude: 50.9375, longitude: 6.9603 },
  { id: "duesseldorf", name: "Düsseldorf", country: "DE", region: "NRW", latitude: 51.2277, longitude: 6.7735 },
  { id: "bonn", name: "Bonn", country: "DE", region: "NRW", latitude: 50.7374, longitude: 7.0982 },
  { id: "aachen", name: "Aachen", country: "DE", region: "NRW", latitude: 50.7753, longitude: 6.0839 },
  { id: "dortmund", name: "Dortmund", country: "DE", region: "NRW", latitude: 51.5136, longitude: 7.4653 },
  { id: "essen", name: "Essen", country: "DE", region: "NRW", latitude: 51.4556, longitude: 7.0116 },
  { id: "duisburg", name: "Duisburg", country: "DE", region: "NRW", latitude: 51.4344, longitude: 6.7623 },
  { id: "bochum", name: "Bochum", country: "DE", region: "NRW", latitude: 51.4818, longitude: 7.2162 },
  { id: "wuppertal", name: "Wuppertal", country: "DE", region: "NRW", latitude: 51.2562, longitude: 7.1508 },
  { id: "bielefeld", name: "Bielefeld", country: "DE", region: "NRW", latitude: 52.0302, longitude: 8.5325 },
  { id: "muenster", name: "Münster", country: "DE", region: "NRW", latitude: 51.9607, longitude: 7.6261 },
  { id: "moenchengladbach", name: "Mönchengladbach", country: "DE", region: "NRW", latitude: 51.1805, longitude: 6.4428 },
  { id: "krefeld", name: "Krefeld", country: "DE", region: "NRW", latitude: 51.3388, longitude: 6.5853 },
  { id: "leverkusen", name: "Leverkusen", country: "DE", region: "NRW", latitude: 51.0459, longitude: 7.0192 },
  { id: "solingen", name: "Solingen", country: "DE", region: "NRW", latitude: 51.1652, longitude: 7.0671 },
  { id: "hagen", name: "Hagen", country: "DE", region: "NRW", latitude: 51.3671, longitude: 7.4633 },
  { id: "hamm", name: "Hamm", country: "DE", region: "NRW", latitude: 51.6739, longitude: 7.815 },
  { id: "gelsenkirchen", name: "Gelsenkirchen", country: "DE", region: "NRW", latitude: 51.5177, longitude: 7.0857 },
  { id: "oberhausen", name: "Oberhausen", country: "DE", region: "NRW", latitude: 51.4963, longitude: 6.8638 },
  { id: "herne", name: "Herne", country: "DE", region: "NRW", latitude: 51.5388, longitude: 7.2257 },
  { id: "neuss", name: "Neuss", country: "DE", region: "NRW", latitude: 51.1981, longitude: 6.6919 },
  { id: "bergisch-gladbach", name: "Bergisch Gladbach", country: "DE", region: "NRW", latitude: 50.9924, longitude: 7.1271 },
  { id: "siegburg", name: "Siegburg", country: "DE", region: "NRW", latitude: 50.8002, longitude: 7.2078 },
  { id: "troisdorf", name: "Troisdorf", country: "DE", region: "NRW", latitude: 50.8136, longitude: 7.1556 },
  { id: "dueren", name: "Düren", country: "DE", region: "NRW", latitude: 50.8043, longitude: 6.4926 },
  { id: "euskirchen", name: "Euskirchen", country: "DE", region: "NRW", latitude: 50.6606, longitude: 6.7877 },
  { id: "koblenz", name: "Koblenz", country: "DE", region: "RP", latitude: 50.3569, longitude: 7.589 },
  { id: "mainz", name: "Mainz", country: "DE", region: "RP", latitude: 49.9929, longitude: 8.2473 },
  { id: "wiesbaden", name: "Wiesbaden", country: "DE", region: "HE", latitude: 50.0782, longitude: 8.2398 },
  { id: "frankfurt", name: "Frankfurt am Main", country: "DE", region: "HE", latitude: 50.1109, longitude: 8.6821 },
  { id: "darmstadt", name: "Darmstadt", country: "DE", region: "HE", latitude: 49.8728, longitude: 8.6512 },
  { id: "mannheim", name: "Mannheim", country: "DE", region: "BW", latitude: 49.4875, longitude: 8.466 },
  { id: "heidelberg", name: "Heidelberg", country: "DE", region: "BW", latitude: 49.3988, longitude: 8.6724 },
  { id: "karlsruhe", name: "Karlsruhe", country: "DE", region: "BW", latitude: 49.0069, longitude: 8.4037 },
  { id: "stuttgart", name: "Stuttgart", country: "DE", region: "BW", latitude: 48.7758, longitude: 9.1829 },
  { id: "freiburg", name: "Freiburg im Breisgau", country: "DE", region: "BW", latitude: 47.999, longitude: 7.8421 },
  { id: "tuebingen", name: "Tübingen", country: "DE", region: "BW", latitude: 48.5216, longitude: 9.0576 },
  { id: "ulm", name: "Ulm", country: "DE", region: "BW", latitude: 48.4011, longitude: 9.9876 },
  { id: "augsburg", name: "Augsburg", country: "DE", region: "BY", latitude: 48.3705, longitude: 10.8978 },
  { id: "munich", name: "München", country: "DE", region: "BY", latitude: 48.1351, longitude: 11.582 },
  { id: "nuernberg", name: "Nürnberg", country: "DE", region: "BY", latitude: 49.4521, longitude: 11.0767 },
  { id: "wuerzburg", name: "Würzburg", country: "DE", region: "BY", latitude: 49.7913, longitude: 9.9534 },
  { id: "regensburg", name: "Regensburg", country: "DE", region: "BY", latitude: 49.0134, longitude: 12.1016 },
  { id: "passau", name: "Passau", country: "DE", region: "BY", latitude: 48.5667, longitude: 13.4319 },
  { id: "kassel", name: "Kassel", country: "DE", region: "HE", latitude: 51.3127, longitude: 9.4797 },
  { id: "hannover", name: "Hannover", country: "DE", region: "NI", latitude: 52.3759, longitude: 9.732 },
  { id: "braunschweig", name: "Braunschweig", country: "DE", region: "NI", latitude: 52.2689, longitude: 10.5268 },
  { id: "hamburg", name: "Hamburg", country: "DE", region: "HH", latitude: 53.5511, longitude: 9.9937 },
  { id: "bremen", name: "Bremen", country: "DE", region: "HB", latitude: 53.0793, longitude: 8.8017 },
  { id: "berlin", name: "Berlin", country: "DE", region: "BE", latitude: 52.52, longitude: 13.405 },
  { id: "leipzig", name: "Leipzig", country: "DE", region: "SN", latitude: 51.3397, longitude: 12.3731 },
  { id: "dresden", name: "Dresden", country: "DE", region: "SN", latitude: 51.0504, longitude: 13.7373 },
  { id: "halle", name: "Halle (Saale)", country: "DE", region: "ST", latitude: 51.4969, longitude: 11.9688 },
  { id: "magdeburg", name: "Magdeburg", country: "DE", region: "ST", latitude: 52.1205, longitude: 11.6276 },
  { id: "erfurt", name: "Erfurt", country: "DE", region: "TH", latitude: 50.9848, longitude: 11.0299 },
  { id: "jena", name: "Jena", country: "DE", region: "TH", latitude: 50.9271, longitude: 11.5892 },
  { id: "rostock", name: "Rostock", country: "DE", region: "MV", latitude: 54.0924, longitude: 12.0991 },
  { id: "luebeck", name: "Lübeck", country: "DE", region: "SH", latitude: 53.8655, longitude: 10.6866 },
  { id: "kiel", name: "Kiel", country: "DE", region: "SH", latitude: 54.3233, longitude: 10.1228 },
  { id: "saarbruecken", name: "Saarbrücken", country: "DE", region: "SL", latitude: 49.2402, longitude: 6.9969 },
  { id: "trier", name: "Trier", country: "DE", region: "RP", latitude: 49.7499, longitude: 6.6371 },
  { id: "maastricht", name: "Maastricht", country: "NL", region: "Limburg", latitude: 50.8514, longitude: 5.691 },
  { id: "liege", name: "Liège", country: "BE", region: "Wallonia", latitude: 50.6326, longitude: 5.5797 },
  { id: "luxembourg", name: "Luxembourg", country: "LU", region: null, latitude: 49.6116, longitude: 6.1319 },
  { id: "brussels", name: "Brussels", country: "BE", region: null, latitude: 50.8503, longitude: 4.3517 },
  { id: "antwerp", name: "Antwerp", country: "BE", region: "Flanders", latitude: 51.2194, longitude: 4.4025 },
  { id: "nijmegen", name: "Nijmegen", country: "NL", region: "Gelderland", latitude: 51.8126, longitude: 5.8372 },
  { id: "arnhem", name: "Arnhem", country: "NL", region: "Gelderland", latitude: 51.9851, longitude: 5.8987 },
  { id: "enschede", name: "Enschede", country: "NL", region: "Overijssel", latitude: 52.2215, longitude: 6.8937 },
  { id: "strasbourg", name: "Strasbourg", country: "FR", region: "Grand Est", latitude: 48.5734, longitude: 7.7521 },
]

const byId = new Map(cities.map((city) => [city.id, city]))

export const findCity = (id: string): City | undefined => byId.get(id)

export const searchCities = (query: string, limit = 12): ReadonlyArray<City> => {
  const needle = query.trim().toLowerCase()
  if (needle === "") return cities.slice(0, limit)
  const starts = cities.filter((city) => city.name.toLowerCase().startsWith(needle))
  const contains = cities.filter(
    (city) => !city.name.toLowerCase().startsWith(needle) && city.name.toLowerCase().includes(needle),
  )
  return [...starts, ...contains].slice(0, limit)
}
