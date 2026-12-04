import { Context, Effect, Layer } from "effect"
import { BadRequest, NotFound } from "../../domain/Errors.ts"
import { MatchDecisionView } from "../../domain/Show.ts"
import { isTributeName, similarityScore } from "../../domain/normalize.ts"
import { Store } from "../db/Store.ts"
import type { SourceError } from "../errors.ts"
import { ConcertSource } from "../source/ConcertSource.ts"
import { addMonths, todayInBerlin } from "../time.ts"

export class Matcher extends Context.Service<
  Matcher,
  {
    readonly matchPending: Effect.Effect<void, SourceError>
    readonly approve: (
      artistId: string,
      attractionId: string,
    ) => Effect.Effect<MatchDecisionView, BadRequest | NotFound>
    readonly reject: (artistId: string) => Effect.Effect<MatchDecisionView, NotFound>
    readonly skip: (artistId: string) => Effect.Effect<MatchDecisionView, NotFound>
    readonly manual: (
      artistId: string,
      attractionId: string,
    ) => Effect.Effect<MatchDecisionView, BadRequest | NotFound>
    readonly reset: (artistId: string) => Effect.Effect<MatchDecisionView, NotFound>
    readonly merge: (
      artistIds: ReadonlyArray<string>,
      attractionId: string,
    ) => Effect.Effect<ReadonlyArray<MatchDecisionView>, BadRequest | NotFound>
  }
>()("concert-list/Matcher") {
  static readonly layer = Layer.effect(
    Matcher,
    Effect.gen(function* () {
      const store = yield* Store
      const source = yield* ConcertSource

      const decisionView = (artistId: string, attractionId: string | null, status: MatchDecisionView["status"], decidedBy: "auto" | "user") =>
        new MatchDecisionView({ spotifyArtistId: artistId, status, attractionId, decidedBy })

      const matchPending = Effect.gen(function* () {
        const artists = yield* store.listArtistsWithoutDecision.pipe(Effect.orDie)
        if (artists.length === 0) return

        const from = todayInBerlin()
        const to = addMonths(from, 12)
        const upcoming = yield* store.upcomingByAttraction(from, to).pipe(Effect.orDie)

        for (const artist of artists) {
          const raw = yield* source.findCandidates(artist.name)
          const scored = raw
            .map((candidate) => {
              const score = similarityScore(artist.name, candidate.name)
              const stats = upcoming.get(candidate.attractionId)
              return {
                attractionId: candidate.attractionId,
                name: candidate.name,
                score,
                upcomingCount: stats?.count ?? 0,
                sampleShows: stats?.samples ?? [],
              }
            })
            .filter((candidate) => candidate.score >= 0.6)
            .filter(
              (candidate) =>
                !(isTributeName(candidate.name) && candidate.score < 1),
            )
            .sort((left, right) => right.score - left.score || right.upcomingCount - left.upcomingCount)
            .slice(0, 5)

          yield* store.replaceCandidates(artist.id, scored).pipe(Effect.orDie)

          const auto =
            scored.length === 1 &&
            scored[0]!.score === 1 &&
            scored[0]!.upcomingCount >= 1

          if (auto) {
            yield* store
              .upsertDecision(
                {
                  spotifyArtistId: artist.id,
                  status: "auto",
                  attractionId: scored[0]!.attractionId,
                  decidedBy: "auto",
                },
                scored[0]!.score,
              )
              .pipe(Effect.orDie)
          } else if (scored.length === 0) {
            yield* store
              .upsertDecision(
                {
                  spotifyArtistId: artist.id,
                  status: "unmatched",
                  attractionId: null,
                  decidedBy: "auto",
                },
                null,
              )
              .pipe(Effect.orDie)
          }
        }
      })

      const requireArtist = (artistId: string) =>
        store.artistExists(artistId).pipe(
          Effect.orDie,
          Effect.flatMap((exists) =>
            exists
              ? Effect.succeed(artistId)
              : Effect.fail(new NotFound({ message: "Unknown artist" })),
          ),
        )

      const approve = (artistId: string, attractionId: string) =>
        Effect.gen(function* () {
          yield* requireArtist(artistId)
          const candidates = yield* store.listCandidates(artistId).pipe(Effect.orDie)
          const candidate = candidates.find((entry) => entry.attractionId === attractionId)
          if (candidate === undefined) {
            return yield* Effect.fail(
              new BadRequest({ message: "That attraction is not a candidate for this artist" }),
            )
          }
          yield* store
            .upsertDecision(
              {
                spotifyArtistId: artistId,
                status: "approved",
                attractionId,
                decidedBy: "user",
              },
              candidate.score,
            )
            .pipe(Effect.orDie)
          return decisionView(artistId, attractionId, "approved", "user")
        })

      const reject = (artistId: string) =>
        Effect.gen(function* () {
          yield* requireArtist(artistId)
          yield* store
            .upsertDecision(
              { spotifyArtistId: artistId, status: "rejected", attractionId: null, decidedBy: "user" },
              null,
            )
            .pipe(Effect.orDie)
          return decisionView(artistId, null, "rejected", "user")
        })

      const skip = (artistId: string) =>
        Effect.gen(function* () {
          yield* requireArtist(artistId)
          yield* store
            .upsertDecision(
              { spotifyArtistId: artistId, status: "skipped", attractionId: null, decidedBy: "user" },
              null,
            )
            .pipe(Effect.orDie)
          return decisionView(artistId, null, "skipped", "user")
        })

      const manual = (artistId: string, attractionId: string) =>
        Effect.gen(function* () {
          yield* requireArtist(artistId)
          if (attractionId.trim() === "") {
            return yield* Effect.fail(new BadRequest({ message: "Attraction id is required" }))
          }
          const valid = yield* source.validateAttraction(attractionId).pipe(
            Effect.mapError(() => new BadRequest({ message: "Could not validate that attraction id" })),
          )
          if (!valid) {
            return yield* Effect.fail(new BadRequest({ message: "Unknown attraction id" }))
          }
          yield* store
            .upsertDecision(
              {
                spotifyArtistId: artistId,
                status: "approved",
                attractionId,
                decidedBy: "user",
              },
              null,
            )
            .pipe(Effect.orDie)
          return decisionView(artistId, attractionId, "approved", "user")
        })

      const reset = (artistId: string) =>
        Effect.gen(function* () {
          yield* requireArtist(artistId)
          yield* store.deleteDecision(artistId).pipe(Effect.orDie)
          return decisionView(artistId, null, "skipped", "user")
        })

      const merge = (artistIds: ReadonlyArray<string>, attractionId: string) =>
        Effect.gen(function* () {
          if (artistIds.length === 0) {
            return yield* Effect.fail(new BadRequest({ message: "Pick at least one artist" }))
          }
          const views: MatchDecisionView[] = []
          for (const artistId of artistIds) {
            yield* requireArtist(artistId)
            yield* store
              .upsertDecision(
                { spotifyArtistId: artistId, status: "approved", attractionId, decidedBy: "user" },
                null,
              )
              .pipe(Effect.orDie)
            views.push(decisionView(artistId, attractionId, "approved", "user"))
          }
          return views
        })

      return Matcher.of({ matchPending, approve, reject, skip, manual, reset, merge })
    }),
  )
}
