import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { Settings } from "../domain/Settings.ts"
import { ReviewResponse, ShowsResponse, StatusResponse } from "../domain/Show.ts"
import { ConcertsClient } from "./services/ConcertsClient.ts"

export const ConcertsClientLayer = ConcertsClient.layer

export const ShowsTag = Query.Tag("concert-list/shows")
export const LibraryTag = Query.Tag("concert-list/library")
export const ReviewTag = Query.Tag("concert-list/review")
export const SettingsTag = Query.Tag("concert-list/settings")

export class ListShows extends Query.Service<ListShows>()("concert-list/ListShows", {
  args: {
    months: Schema.Number,
    maxDistanceKm: Schema.Number,
    search: Schema.String,
    includeFestivals: Schema.Boolean,
    includeCancelled: Schema.Boolean,
  },
  success: ShowsResponse,
  error: Schema.String,
  staleTime: "30 seconds",
  tags: [ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .getShows({
            query: {
              months: args.months,
              maxDistanceKm: args.maxDistanceKm,
              search: args.search,
              includeFestivals: args.includeFestivals,
              includeCancelled: args.includeCancelled,
            },
          })
          .pipe(Effect.mapError((error) => String(error)))
    }),
  )
}

export class StatusQuery extends Query.Service<StatusQuery>()("concert-list/Status", {
  success: StatusResponse,
  error: Schema.String,
  staleTime: "10 seconds",
  tags: [ShowsTag, LibraryTag, ReviewTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () => client.concerts.getStatus().pipe(Effect.mapError((error) => String(error)))
    }),
  )
}

export class ReviewQueue extends Query.Service<ReviewQueue>()("concert-list/ReviewQueue", {
  success: ReviewResponse,
  error: Schema.String,
  staleTime: "10 seconds",
  tags: [ReviewTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () => client.concerts.getReview().pipe(Effect.mapError((error) => String(error)))
    }),
  )
}

export class AppSettings extends Query.Service<AppSettings>()("concert-list/Settings", {
  success: Settings,
  error: Schema.String,
  staleTime: "30 seconds",
  tags: [SettingsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () => client.concerts.getSettings().pipe(Effect.mapError((error) => String(error)))
    }),
  )
}
