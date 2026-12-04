import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { spotifyArtistUrl } from "../domain/spotify.ts"
import type { ReviewItem } from "../domain/Show.ts"
import { ReviewQueue, ReviewTag, ShowsTag } from "../concerts/queries.ts"
import { ConcertsClient } from "../concerts/services/ConcertsClient.ts"

export const ReviewMessage = UiSchema.TaggedEnum({
  SelectedManual: { artistId: Schema.String },
  UpdatedManualId: { attractionId: Schema.String },
  CancelledManual: {},
  UpdatedMergeId: { attractionId: Schema.String },
  ToggledSelected: { artistId: Schema.String },
  PressedApprove: { artistId: Schema.String, attractionId: Schema.String },
  PressedReject: { artistId: Schema.String },
  PressedSkip: { artistId: Schema.String },
  PressedReset: { artistId: Schema.String },
  PressedManual: { artistId: Schema.String, attractionId: Schema.String },
  PressedMerge: { spotifyArtistIds: Schema.Array(Schema.String), attractionId: Schema.String },
  PressedApproveExact: {
    pairs: Schema.Array(Schema.Struct({ artistId: Schema.String, attractionId: Schema.String })),
  },
  Updated: {},
  Failed: { message: Schema.String },
})

const updated = () => ReviewMessage.Updated()
const failed = (error: unknown) => ReviewMessage.Failed({ message: String(error) })

class ApproveMatch extends Command.Service<ApproveMatch>()("concert-list/ApproveMatch", {
  args: { artistId: Schema.String, attractionId: Schema.String },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .approveMatch({ params: { artistId: args.artistId }, payload: { attractionId: args.attractionId } })
          .pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

class RejectMatch extends Command.Service<RejectMatch>()("concert-list/RejectMatch", {
  args: { artistId: Schema.String },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .rejectMatch({ params: { artistId: args.artistId }, payload: {} })
          .pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

class SkipMatch extends Command.Service<SkipMatch>()("concert-list/SkipMatch", {
  args: { artistId: Schema.String },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .skipMatch({ params: { artistId: args.artistId }, payload: {} })
          .pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

class ResetMatch extends Command.Service<ResetMatch>()("concert-list/ResetMatch", {
  args: { artistId: Schema.String },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .resetMatch({ params: { artistId: args.artistId }, payload: {} })
          .pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

class ManualMatch extends Command.Service<ManualMatch>()("concert-list/ManualMatch", {
  args: { artistId: Schema.String, attractionId: Schema.String },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .manualMatch({ params: { artistId: args.artistId }, payload: { attractionId: args.attractionId } })
          .pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

class MergeMatches extends Command.Service<MergeMatches>()("concert-list/MergeMatches", {
  args: { spotifyArtistIds: Schema.Array(Schema.String), attractionId: Schema.String },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .mergeMatches({
            payload: { spotifyArtistIds: args.spotifyArtistIds, attractionId: args.attractionId },
          })
          .pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

class ApproveExact extends Command.Service<ApproveExact>()("concert-list/ApproveExact", {
  args: { pairs: Schema.Array(Schema.Struct({ artistId: Schema.String, attractionId: Schema.String })) },
  success: ReviewMessage,
  invalidates: () => [ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        Effect.all(
          args.pairs.map((pair) =>
            client.concerts.approveMatch({
              params: { artistId: pair.artistId },
              payload: { attractionId: pair.attractionId },
            }),
          ),
          { discard: true },
        ).pipe(Effect.match({ onSuccess: updated, onFailure: failed }))
    }),
  )
}

const CandidateCard = (h: any, item: ReviewItem, selected: boolean) =>
  h.article.class("review-card").key(item.spotifyArtistId).children(
    h.header.class("review-head").children(
      h.h3(
        spotifyArtistUrl(item.spotifyArtistId) === null
          ? item.name
          : h.a
              .class("artist-link")
              .attr("href", spotifyArtistUrl(item.spotifyArtistId)!)
              .attr("target", "_blank")
              .attr("rel", "noopener noreferrer")
              .children(item.name),
      ),
      h.span.class("chips").children(
        ...item.sources.map((source) => h.span.class("chip").key(source).children(source)),
      ),
      h.label.class("toggle").children(
        h.input
          .attr("type", "checkbox")
          .checked(selected)
          .on("change", () => ReviewMessage.ToggledSelected({ artistId: item.spotifyArtistId })),
        "Merge",
      ),
    ),
    item.candidates.length === 0
      ? h.p.class("muted").children(
          "No candidate found. Paste a Ticketmaster attraction ID to match it manually.",
        )
      : h.ul.class("candidates").children(
          ...item.candidates.map((candidate) =>
            h.li.class("candidate").key(candidate.attractionId).children(
              h.div.class("candidate-main").children(
                h.strong(candidate.name),
                h.span.class("muted").children(
                  ` · score ${candidate.score.toFixed(2)} · ${candidate.upcomingCount} upcoming`,
                ),
                candidate.sampleShows.length > 0 &&
                  h.div.class("samples").children(candidate.sampleShows.join(" · ")),
              ),
              h.div.class("candidate-actions").children(
                h.button
                  .on("click", () =>
                    ReviewMessage.PressedApprove({
                      artistId: item.spotifyArtistId,
                      attractionId: candidate.attractionId,
                    }),
                  )
                  .children("Approve"),
                h.button
                  .on("click", () => ReviewMessage.PressedReject({ artistId: item.spotifyArtistId }))
                  .children("Reject"),
              ),
            ),
          ),
        ),
    h.div.class("review-actions").children(
      h.button
        .on("click", () => ReviewMessage.SelectedManual({ artistId: item.spotifyArtistId }))
        .children("Manual ID"),
      h.button
        .on("click", () => ReviewMessage.PressedSkip({ artistId: item.spotifyArtistId }))
        .children("Skip"),
      h.button
        .on("click", () => ReviewMessage.PressedReset({ artistId: item.spotifyArtistId }))
        .children("Reset"),
    ),
  )

export const ReviewPageNoDeps = Html.component({
  name: "ReviewPage",
  model: Schema.Struct({
    manualArtistId: Schema.String,
    manualAttractionId: Schema.String,
    mergeAttractionId: Schema.String,
    selected: Schema.Array(Schema.String),
  }),
  message: ReviewMessage,
  queries: {
    review: { query: ReviewQueue, args: () => ({}) },
  },
}).make({
  init: () => ({ manualArtistId: "", manualAttractionId: "", mergeAttractionId: "", selected: [] }),
  update: {
    SelectedManual: ($, { artistId }) => $.evolve({ manualArtistId: artistId, manualAttractionId: "" }),
    UpdatedManualId: ($, { attractionId }) => $.evolve({ manualAttractionId: attractionId }),
    CancelledManual: ($) => $.evolve({ manualArtistId: "", manualAttractionId: "" }),
    UpdatedMergeId: ($, { attractionId }) => $.evolve({ mergeAttractionId: attractionId }),
    ToggledSelected: ($, { artistId }) =>
      $.evolve({
        selected: $.model.selected.includes(artistId)
          ? $.model.selected.filter((id) => id !== artistId)
          : [...$.model.selected, artistId],
      }),
    PressedApprove: ($, { artistId, attractionId }) =>
      $.run(ApproveMatch.make({ artistId, attractionId })),
    PressedReject: ($, { artistId }) => $.run(RejectMatch.make({ artistId })),
    PressedSkip: ($, { artistId }) => $.run(SkipMatch.make({ artistId })),
    PressedReset: ($, { artistId }) => $.run(ResetMatch.make({ artistId })),
    PressedManual: ($, { artistId, attractionId }) =>
      $.run(ManualMatch.make({ artistId, attractionId })),
    PressedMerge: ($, { spotifyArtistIds, attractionId }) =>
      $.run(MergeMatches.make({ spotifyArtistIds, attractionId })),
    PressedApproveExact: ($, { pairs }) =>
      pairs.length === 0 ? $.model : $.run(ApproveExact.make({ pairs })),
    Updated: ($) =>
      $.evolve({ manualArtistId: "", manualAttractionId: "", mergeAttractionId: "", selected: [] }),
    Failed: ($) => $.model,
  },
  view: (h, model) =>
    h.main.class("page").children(
      h.h1("Review"),
      h.p.class("lede").children(
        "Approve, reject, or manually match the artists Ticketmaster could not resolve with confidence.",
      ),
      AsyncResult.match(h.queries.review, {
        onInitial: () => h.p.class("state").children("Loading review queue…"),
        onFailure: () => h.div.class("state error").attr("role", "alert").children("Could not load the review queue."),
        onSuccess: ({ value }) => {
          const pairs = value.items.flatMap((item) =>
            item.candidates.length === 1 && item.candidates[0]!.score === 1
              ? [{ artistId: item.spotifyArtistId, attractionId: item.candidates[0]!.attractionId }]
              : [],
          )
          return h.div.children(
            h.div.class("review-toolbar").children(
              h.button
                .disabled(h.isRunning(ApproveExact) || pairs.length === 0)
                .on("click", () => ReviewMessage.PressedApproveExact({ pairs }))
                .children(`Approve all exact (${pairs.length})`),
              h.span.class("muted").children(
                `${value.items.length} need review · ${value.unmatched.length} unmatched`,
              ),
            ),
            model.manualArtistId !== "" &&
              h.form.class("inline-form").children(
                h.span.class("muted").children("Attraction ID for "),
                h.strong(model.manualArtistId),
                h.input
                  .attr("placeholder", "e.g. K8vZ917KAA7")
                  .value(model.manualAttractionId)
                  .on("input", ({ value }) => ReviewMessage.UpdatedManualId({ attractionId: value })),
                h.button
                  .attr("type", "button")
                  .disabled(model.manualAttractionId === "")
                  .on("click", () =>
                    ReviewMessage.PressedManual({
                      artistId: model.manualArtistId,
                      attractionId: model.manualAttractionId,
                    }),
                  )
                  .children("Use"),
                h.button
                  .attr("type", "button")
                  .on("click", () => ReviewMessage.CancelledManual())
                  .children("Cancel"),
              ),
            model.selected.length > 0 &&
              h.form.class("inline-form").children(
                h.span.class("muted").children(`Merge ${model.selected.length} artists onto`),
                h.input
                  .attr("placeholder", "Attraction ID")
                  .value(model.mergeAttractionId)
                  .on("input", ({ value }) => ReviewMessage.UpdatedMergeId({ attractionId: value })),
                h.button
                  .attr("type", "button")
                  .disabled(model.mergeAttractionId === "")
                  .on("click", () =>
                    ReviewMessage.PressedMerge({
                      spotifyArtistIds: model.selected,
                      attractionId: model.mergeAttractionId,
                    }),
                  )
                  .children("Merge"),
              ),
            h.section.children(
              h.h2("Needs review"),
              value.items.length === 0
                ? h.p.class("muted").children("Nothing pending. Nice.")
                : h.div.class("review-grid").children(
                    ...value.items.map((item) =>
                      CandidateCard(h, item, model.selected.includes(item.spotifyArtistId)),
                    ),
                  ),
            ),
            h.section.children(
              h.h2("Unmatched"),
              value.unmatched.length === 0
                ? h.p.class("muted").children("No unmatched artists.")
                : h.div.class("review-grid").children(
                    ...value.unmatched.map((item) =>
                      CandidateCard(h, item, model.selected.includes(item.spotifyArtistId)),
                    ),
                  ),
            ),
          )
        },
      }),
    ),
})

export const ReviewPage = ReviewPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ApproveMatch.layer,
      RejectMatch.layer,
      SkipMatch.layer,
      ResetMatch.layer,
      ManualMatch.layer,
      MergeMatches.layer,
      ApproveExact.layer,
    ),
  ),
)
