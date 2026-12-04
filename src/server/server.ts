import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { createServer } from "node:http"
import { ConcertsApi } from "../domain/ConcertsApi.ts"
import { ApiHandlers } from "./ApiLive.ts"
import { AuthRoutes } from "./auth/routes.ts"
import { SpotifyAuth } from "./auth/SpotifyAuth.ts"
import { env } from "./config.ts"
import { prepareDatabase } from "./db/bootstrap.ts"
import { DbLive, databasePath } from "./db/Db.ts"
import { Store } from "./db/Store.ts"
import { DemoSeed } from "./demo/DemoSeed.ts"
import { Matcher } from "./matching/Matcher.ts"
import { ShowQuery } from "./shows/ShowQuery.ts"
import { ShowSync } from "./shows/ShowSync.ts"
import { LibrarySync } from "./spotify/LibrarySync.ts"
import { SpotifyClient } from "./spotify/SpotifyClient.ts"
import { makeConcertSourceLayer } from "./source/TicketmasterSource.ts"
import { StaticRoutes } from "./StaticRoutes.ts"

prepareDatabase(databasePath)

const ApiRoutes = HttpApiBuilder.layer(ConcertsApi).pipe(Layer.provide(ApiHandlers))
const ApiAndAuth = Layer.mergeAll(ApiRoutes, AuthRoutes, StaticRoutes)

const StoreLive = Store.layer.pipe(Layer.provideMerge(Layer.merge(DbLive, FetchHttpClient.layer)))
const SourceLive = makeConcertSourceLayer.pipe(Layer.provideMerge(StoreLive))
const AuthLive = SpotifyAuth.layer.pipe(Layer.provideMerge(SourceLive))
const SpotifyClientLive = SpotifyClient.layer.pipe(Layer.provideMerge(AuthLive))
const LibraryLive = LibrarySync.layer.pipe(Layer.provideMerge(SpotifyClientLive))
const MatcherLive = Matcher.layer.pipe(Layer.provideMerge(LibraryLive))
const ShowSyncLive = ShowSync.layer.pipe(Layer.provideMerge(MatcherLive))
const ShowQueryLive = ShowQuery.layer.pipe(Layer.provideMerge(ShowSyncLive))
const DemoLive = DemoSeed.layer.pipe(Layer.provideMerge(ShowQueryLive))

const App = ApiAndAuth.pipe(Layer.provide(DemoLive))

const Server = HttpRouter.serve(App).pipe(
  Layer.provide(DemoLive),
  Layer.provide(NodeHttpServer.layer(createServer, { port: env.port })),
)

Layer.launch(Server).pipe(NodeRuntime.runMain)
