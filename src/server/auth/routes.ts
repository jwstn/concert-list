import { Effect, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { SpotifyAuth } from "./SpotifyAuth.ts"
import { env } from "../config.ts"

const redirectHome = (query: string) =>
  HttpServerResponse.redirect(`${env.appOrigin}/${query}`)

const login = HttpRouter.add("GET", "/auth/login", () =>
  Effect.gen(function* () {
    const auth = yield* SpotifyAuth
    const url = yield* auth.loginUrl.pipe(
      Effect.match({
        onFailure: () => `${env.appOrigin}/?auth=missing-config`,
        onSuccess: (value) => value,
      }),
    )
    return HttpServerResponse.redirect(url)
  }),
)

const callback = HttpRouter.add("GET", "/auth/callback", () =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const url = new URL(request.url, "http://localhost")
    const code = url.searchParams.get("code")
    const state = url.searchParams.get("state")
    const error = url.searchParams.get("error")
    if (error !== null || code === null || state === null) {
      return redirectHome("?auth=error")
    }
    const auth = yield* SpotifyAuth
    const ok = yield* auth.handleCallback(code, state).pipe(
      Effect.match({ onFailure: () => false, onSuccess: () => true }),
    )
    return redirectHome(ok ? "?auth=ok" : "?auth=error")
  }),
)

const logout = HttpRouter.add("GET", "/auth/logout", () =>
  Effect.gen(function* () {
    const auth = yield* SpotifyAuth
    yield* auth.logout.pipe(Effect.orDie)
    return redirectHome("?auth=logout")
  }),
)

export const AuthRoutes = Layer.mergeAll(login, callback, logout)
