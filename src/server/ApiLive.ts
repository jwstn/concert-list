import { Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { ConcertsApi } from "../domain/ConcertsApi.ts"
import { findCity } from "../domain/cities.ts"
import { BadRequest, Conflict, NeedsReauth, NotFound, Upstream } from "../domain/Errors.ts"
import {
  AuthStatusResponse,
  LibrarySyncResult,
  MatchDecisionView,
  ReviewItem,
  ReviewResponse,
  ShowRefreshResult,
  StatusResponse,
} from "../domain/Show.ts"
import { isValidRadius } from "../domain/Settings.ts"
import { SpotifyAuth } from "./auth/SpotifyAuth.ts"
import { env } from "./config.ts"
import { Store } from "./db/Store.ts"
import { DemoSeed } from "./demo/DemoSeed.ts"
import { SourceError, SpotifyError } from "./errors.ts"
import { Matcher } from "./matching/Matcher.ts"
import { ShowQuery } from "./shows/ShowQuery.ts"
import { ShowSync } from "./shows/ShowSync.ts"
import { LibrarySync } from "./spotify/LibrarySync.ts"

const toApiError = (error: unknown): BadRequest | NeedsReauth | NotFound | Conflict | Upstream => {
  if (
    error instanceof BadRequest ||
    error instanceof NeedsReauth ||
    error instanceof NotFound ||
    error instanceof Conflict ||
    error instanceof Upstream
  ) {
    return error
  }
  if (error instanceof SourceError || error instanceof SpotifyError) {
    return new Upstream({ message: error.message })
  }
  return new Upstream({ message: error instanceof Error ? error.message : String(error) })
}

export const ApiHandlers = HttpApiBuilder.group(
  ConcertsApi,
  "concerts",
  Effect.fn(function* (handlers) {
    const store = yield* Store
    const shows = yield* ShowQuery
    const matcher = yield* Matcher
    const library = yield* LibrarySync
    const showSync = yield* ShowSync
    const auth = yield* SpotifyAuth
    const demo = yield* DemoSeed

    return handlers.handleAll({
      getShows: ({ query }) =>
        Effect.gen(function* () {
          yield* demo.ensure.pipe(Effect.mapError(toApiError))
          return yield* shows.list(query)
        }).pipe(Effect.mapError(toApiError)),

      getStatus: () =>
        Effect.gen(function* () {
          yield* demo.ensure.pipe(Effect.ignore)
          return yield* shows.status
        }),

      getReview: () =>
        Effect.gen(function* () {
          const review = yield* store.listReviewArtists.pipe(Effect.orDie)
          const unmatched = yield* store.listUnmatchedArtists.pipe(Effect.orDie)
          const toItem = (artist: { id: string; name: string; sources: ReadonlyArray<string> }) =>
            Effect.gen(function* () {
              const candidates = yield* store.listCandidates(artist.id).pipe(Effect.orDie)
              return new ReviewItem({
                spotifyArtistId: artist.id,
                name: artist.name,
                sources: [...artist.sources],
                candidates: candidates.map((candidate) => ({
                  attractionId: candidate.attractionId,
                  name: candidate.name,
                  score: candidate.score,
                  upcomingCount: candidate.upcomingCount,
                  sampleShows: [...candidate.sampleShows],
                })),
              })
            })
          return new ReviewResponse({
            items: yield* Effect.forEach(review, toItem),
            unmatched: yield* Effect.forEach(unmatched, toItem),
          })
        }),

      getSettings: () => store.getSettings.pipe(Effect.mapError(toApiError)),

      updateSettings: ({ payload }) =>
        Effect.gen(function* () {
          if (findCity(payload.cityId) === undefined) {
            return yield* Effect.fail(new BadRequest({ message: "Unknown city" }))
          }
          if (!isValidRadius(payload.radiusKm)) {
            return yield* Effect.fail(
              new BadRequest({ message: "Radius must be between 10 and 250 km in steps of 10" }),
            )
          }
          const saved = yield* store.putSettings(payload).pipe(Effect.orDie)
          yield* showSync.refresh.pipe(Effect.ignore)
          return saved
        }).pipe(Effect.mapError(toApiError)),

      getAuthStatus: () => auth.status.pipe(Effect.map((value) => new AuthStatusResponse(value))),

      syncLibrary: () =>
        Effect.gen(function* () {
          if (env.demoMode) {
            yield* demo.ensure.pipe(Effect.mapError(toApiError))
            const state = yield* store.getSyncStateAll.pipe(Effect.orDie)
            const count = yield* store.countArtists.pipe(Effect.orDie)
            return new LibrarySyncResult({
              artists: count,
              playlistsRead: 0,
              playlistsSkipped: 0,
              syncedAt: state["library.syncedAt"] ?? new Date().toISOString(),
              demoMode: true,
            })
          }
          const result = yield* library.sync.pipe(Effect.mapError(toApiError))
          yield* matcher.matchPending.pipe(Effect.mapError(toApiError))
          return new LibrarySyncResult({ ...result, demoMode: false })
        }),

      refreshShows: () => showSync.refresh.pipe(Effect.mapError(toApiError)),

      approveMatch: ({ params, payload }) =>
        matcher.approve(params.artistId, payload.attractionId).pipe(Effect.mapError(toApiError)),

      rejectMatch: ({ params }) => matcher.reject(params.artistId).pipe(Effect.mapError(toApiError)),

      skipMatch: ({ params }) => matcher.skip(params.artistId).pipe(Effect.mapError(toApiError)),

      manualMatch: ({ params, payload }) =>
        matcher.manual(params.artistId, payload.attractionId).pipe(Effect.mapError(toApiError)),

      resetMatch: ({ params }) => matcher.reset(params.artistId).pipe(Effect.mapError(toApiError)),

      mergeMatches: ({ payload }) =>
        matcher.merge(payload.spotifyArtistIds, payload.attractionId).pipe(Effect.mapError(toApiError)),

      resetData: () =>
        Effect.gen(function* () {
          yield* store.reset.pipe(Effect.orDie)
          yield* auth.logout.pipe(Effect.mapError(toApiError))
          return { ok: true }
        }),
    })
  }),
)
