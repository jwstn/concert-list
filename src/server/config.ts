try {
  process.loadEnvFile()
} catch {
  // No .env file; rely on the real environment.
}

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const ticketmasterApiKey = process.env["TICKETMASTER_API_KEY"] ?? ""
const demoModeFlag = process.env["DEMO_MODE"]

export const env = {
  port: num(process.env["PORT"], 3000),
  appOrigin: process.env["APP_ORIGIN"] ?? "http://127.0.0.1:5173",
  spotifyClientId: process.env["SPOTIFY_CLIENT_ID"] ?? "",
  spotifyClientSecret: process.env["SPOTIFY_CLIENT_SECRET"] ?? "",
  spotifyRedirectUri: process.env["SPOTIFY_REDIRECT_URI"] ?? "http://127.0.0.1:3000/auth/callback",
  ticketmasterApiKey,
  authPath: process.env["AUTH_PATH"] ?? "data/auth.json",
  // Demo is the default when no Ticketmaster key is configured. Set
  // DEMO_MODE=0 to disable it, or DEMO_MODE=1 to force it.
  demoMode: demoModeFlag === "1" || (demoModeFlag !== "0" && ticketmasterApiKey.trim() === ""),
  serveStatic: process.env["SERVE_STATIC"] === "1" || process.env["NODE_ENV"] === "production",
} as const

export const hasTicketmaster = (): boolean => env.ticketmasterApiKey.trim() !== ""
export const hasSpotify = (): boolean => env.spotifyClientId.trim() !== ""
