import { Context, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ConcertsApi } from "../../domain/ConcertsApi.ts"

export class ConcertsClient extends Context.Service<
  ConcertsClient,
  HttpApiClient.ForApi<typeof ConcertsApi>
>()("concert-list/Client") {
  static readonly layer = Layer.effect(ConcertsClient, HttpApiClient.make(ConcertsApi)).pipe(
    Layer.provide(FetchHttpClient.layer),
  )
}
