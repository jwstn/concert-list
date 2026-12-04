import { createHash, randomBytes } from "node:crypto"
import { renameSync } from "node:fs"
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { Context, Effect, Layer } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { BadRequest, NeedsReauth, Upstream } from "../../domain/Errors.ts"
import { env } from "../config.ts"
import { Store } from "../db/Store.ts"
import { SpotifyError } from "../errors.ts"

interface StoredAuth {
  readonly refreshToken: string
  readonly scope: string
  readonly obtainedAt: string
}

interface PendingLogin {
  readonly verifier: string
  readonly createdAt: number
}

const AUTH_URL = "https://accounts.spotify.com/authorize"
const TOKEN_URL = "https://accounts.spotify.com/api/token"
const SCOPES = [
  "playlist-read-private",
  "playlist-read-collaborative",
  "user-library-read",
  "user-follow-read",
].join(" ")

const base64url = (value: Buffer): string => value.toString("base64url")
const stateTtlMs = 10 * 60 * 1000

export class SpotifyAuth extends Context.Service<
  SpotifyAuth,
  {
    readonly status: Effect.Effect<{
      authenticated: boolean
      needsReauth: boolean
      expiresAt: string | null
      scope: string | null
      clientConfigured: boolean
    }>
    readonly loginUrl: Effect.Effect<string, BadRequest>
    readonly handleCallback: (code: string, state: string) => Effect.Effect<void, unknown>
    readonly getAccessToken: Effect.Effect<string, unknown>
    readonly refreshAccessToken: Effect.Effect<string, unknown>
    readonly logout: Effect.Effect<void>
    readonly markNeedsReauth: Effect.Effect<void>
  }
>()("concert-list/SpotifyAuth") {
  static readonly layer = Layer.effect(
    SpotifyAuth,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const store = yield* Store
      const pending = new Map<string, PendingLogin>()
      let access: { token: string; expiresAt: number } | null = null

      const readAuth = Effect.tryPromise(() => readFile(env.authPath, "utf8")).pipe(
        Effect.map((text) => {
          try {
            const parsed = JSON.parse(text) as StoredAuth
            return typeof parsed.refreshToken === "string" && parsed.refreshToken !== ""
              ? parsed
              : null
          } catch {
            try {
              renameSync(env.authPath, `${env.authPath}.corrupt-${new Date().toISOString().replace(/[:.]/g, "-")}`)
            } catch {
              // Nothing to back up.
            }
            return null
          }
        }),
        Effect.match({ onFailure: () => null, onSuccess: (value) => value }),
      )

      const writeAuth = (auth: StoredAuth) =>
        Effect.gen(function* () {
          const dir = dirname(env.authPath)
          const temp = `${env.authPath}.tmp`
          yield* Effect.tryPromise(() => mkdir(dir, { recursive: true }))
          yield* Effect.tryPromise(() =>
            writeFile(temp, JSON.stringify(auth, null, 2), { mode: 0o600 }),
          )
          yield* Effect.tryPromise(() => rename(temp, env.authPath))
        }).pipe(Effect.orDie)

      const deleteAuth = Effect.tryPromise(() => unlink(env.authPath)).pipe(
        Effect.catch(() => Effect.void),
      )

      const exchange = (body: Record<string, string>) =>
        Effect.gen(function* () {
          const request = HttpClientRequest.post(TOKEN_URL).pipe(
            HttpClientRequest.bodyUrlParams(body),
            HttpClientRequest.setHeader("content-type", "application/x-www-form-urlencoded"),
          )
          const response = yield* http.execute(request).pipe(
            Effect.mapError((cause) => new Upstream({ message: `Spotify token request failed: ${String(cause)}` })),
          )
          if (response.status !== 200) {
            const text = yield* response.text.pipe(
              Effect.catch(() => Effect.succeed("")),
            )
            if (response.status === 400 && text.includes("invalid_grant")) {
              yield* store.setSyncState("auth.needsReauth", "1").pipe(Effect.orDie)
              return yield* Effect.fail(new NeedsReauth({ message: "Spotify login expired" }))
            }
            return yield* Effect.fail(
              new Upstream({ message: `Spotify token endpoint returned ${response.status}` }),
            )
          }
          const raw = yield* response.json.pipe(
            Effect.mapError((cause) => new Upstream({ message: `Spotify token response unreadable: ${String(cause)}` })),
          )
          const json = raw as {
            access_token?: string
            expires_in?: number
            refresh_token?: string
            scope?: string
          }
          if (typeof json.access_token !== "string") {
            return yield* Effect.fail(new Upstream({ message: "Spotify token response had no access_token" }))
          }
          return json
        })

      const loginUrl = Effect.gen(function* () {
        if (env.spotifyClientId.trim() === "") {
          return yield* Effect.fail(
            new BadRequest({ message: "SPOTIFY_CLIENT_ID is not configured" }),
          )
        }
        const verifier = base64url(randomBytes(48))
        const challenge = base64url(createHash("sha256").update(verifier).digest())
        const state = base64url(randomBytes(24))
        pending.set(state, { verifier, createdAt: Date.now() })
        for (const [key, value] of pending) {
          if (Date.now() - value.createdAt > stateTtlMs) pending.delete(key)
        }
        const url = new URL(AUTH_URL)
        url.searchParams.set("response_type", "code")
        url.searchParams.set("client_id", env.spotifyClientId)
        url.searchParams.set("redirect_uri", env.spotifyRedirectUri)
        url.searchParams.set("scope", SCOPES)
        url.searchParams.set("state", state)
        url.searchParams.set("code_challenge_method", "S256")
        url.searchParams.set("code_challenge", challenge)
        return url.toString()
      })

      const handleCallback = Effect.fn("SpotifyAuth.handleCallback")(function* (
        code: string,
        state: string,
      ) {
        const entry = pending.get(state)
        pending.delete(state)
        if (entry === undefined || Date.now() - entry.createdAt > stateTtlMs) {
          return yield* Effect.fail(new BadRequest({ message: "Invalid or expired OAuth state" }))
        }
        const json = yield* exchange({
          grant_type: "authorization_code",
          code,
          redirect_uri: env.spotifyRedirectUri,
          client_id: env.spotifyClientId,
          code_verifier: entry.verifier,
        })
        if (typeof json.refresh_token !== "string") {
          return yield* Effect.fail(new Upstream({ message: "Spotify did not return a refresh token" }))
        }
        access = {
          token: json.access_token!,
          expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
        }
        yield* writeAuth({
          refreshToken: json.refresh_token,
          scope: json.scope ?? SCOPES,
          obtainedAt: new Date().toISOString(),
        })
        yield* store.setSyncState("auth.needsReauth", "0")
      })

      const refreshAccessToken = Effect.gen(function* () {
        const auth = yield* readAuth
        if (auth === null) {
          return yield* Effect.fail(new NeedsReauth({ message: "No Spotify login" }))
        }
        const json = yield* exchange({
          grant_type: "refresh_token",
          refresh_token: auth.refreshToken,
          client_id: env.spotifyClientId,
        })
        const nextRefresh = typeof json.refresh_token === "string" ? json.refresh_token : auth.refreshToken
        access = {
          token: json.access_token!,
          expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
        }
        if (nextRefresh !== auth.refreshToken) {
          yield* writeAuth({
            refreshToken: nextRefresh,
            scope: json.scope ?? auth.scope,
            obtainedAt: auth.obtainedAt,
          })
        }
        return json.access_token!
      })

      const getAccessToken = Effect.gen(function* () {
        if (access !== null && access.expiresAt - Date.now() > 10 * 60_000) return access.token
        return yield* refreshAccessToken
      })

      const status = Effect.gen(function* () {
        const auth = yield* readAuth
        const needsReauth = (yield* store.getSyncState("auth.needsReauth")) === "1"
        return {
          authenticated: auth !== null,
          needsReauth,
          expiresAt: access === null ? null : new Date(access.expiresAt).toISOString(),
          scope: auth?.scope ?? null,
          clientConfigured: env.spotifyClientId.trim() !== "",
        }
      }).pipe(Effect.orDie)

      const logout = Effect.gen(function* () {
        access = null
        yield* deleteAuth
        yield* store.setSyncState("auth.needsReauth", "0").pipe(Effect.orDie)
      }).pipe(Effect.orDie)

      const markNeedsReauth = store.setSyncState("auth.needsReauth", "1").pipe(Effect.orDie)

      return SpotifyAuth.of({
        status,
        loginUrl,
        handleCallback,
        getAccessToken,
        refreshAccessToken,
        logout,
        markNeedsReauth,
      })
    }),
  )
}
