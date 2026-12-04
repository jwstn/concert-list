import { Context, Effect, Layer } from "effect"
import { HttpClient } from "effect/http"
import { NeedsReauth } from "../../domain/Errors.ts"
import { SpotifyError } from "../errors.ts"
import { SpotifyAuth } from "../auth/SpotifyAuth.ts"

const BASE = "https://api.spotify.com/v1"

const sleep = (ms: number) => Effect.sleep(`${ms} millis`)

export class SpotifyClient extends Context.Service<
  SpotifyClient,
  {
    readonly getJson: <T>(
      path: string,
      params?: Readonly<Record<string, string | number>>,
    ) => Effect.Effect<T, SpotifyError | NeedsReauth>
  }
>()("concert-list/SpotifyClient") {
  static readonly layer = Layer.effect(
    SpotifyClient,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* SpotifyAuth

      const getJson = <T>(
        path: string,
        params: Readonly<Record<string, string | number>> = {},
        attempt = 0,
      ): Effect.Effect<T, SpotifyError | NeedsReauth> =>
        Effect.gen(function* () {
          const token = yield* auth.getAccessToken.pipe(
            Effect.mapError((error) =>
              error instanceof NeedsReauth ? error : new SpotifyError(String(error)),
            ),
          )
          const response = yield* http
            .get(`${BASE}${path}`, {
              urlParams: params,
              headers: { authorization: `Bearer ${token}` },
            })
            .pipe(Effect.mapError((cause) => new SpotifyError(String(cause))))

          if (response.status === 401 && attempt === 0) {
            yield* auth.refreshAccessToken.pipe(
              Effect.mapError((error) =>
                error instanceof NeedsReauth ? error : new SpotifyError(String(error)),
              ),
            )
            return yield* getJson<T>(path, params, attempt + 1)
          }

          if (response.status === 429 && attempt < 2) {
            const retryAfter = Number(response.headers["retry-after"] ?? "1")
            yield* sleep(Math.min(Math.max(retryAfter, 1), 10) * 1000)
            return yield* getJson<T>(path, params, attempt + 1)
          }

          if (response.status < 200 || response.status >= 300) {
            const text = yield* response.text.pipe(Effect.catch(() => Effect.succeed("")))
            return yield* Effect.fail(
              new SpotifyError(
                `Spotify ${response.status} on ${path}: ${text.slice(0, 200)}`,
                response.status,
              ),
            )
          }

          const json = yield* response.json.pipe(
            Effect.mapError((cause) => new SpotifyError(`Unreadable Spotify response: ${String(cause)}`)),
          )
          return json as T
        })

      return SpotifyClient.of({ getJson })
    }),
  )
}
