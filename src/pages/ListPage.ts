import { Effect, Layer, Schema } from "effect"
import { defaultSettings } from "../domain/Settings.ts"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { formatDay, groupByDay, ShowRow } from "../concerts/components.ts"
import { ListShows, ReviewTag, ShowsTag, StatusQuery, LibraryTag } from "../concerts/queries.ts"
import { ConcertsClient } from "../concerts/services/ConcertsClient.ts"

export const ListMessage = UiSchema.TaggedEnum({
  UpdatedSearch: { search: Schema.String },
  UpdatedMonths: { months: Schema.Number },
  UpdatedDistance: { maxDistanceKm: Schema.Number },
  ToggledFestivals: { includeFestivals: Schema.Boolean },
  ToggledCancelled: { includeCancelled: Schema.Boolean },
  LoadedRadius: { radiusKm: Schema.Number },
  PressedRefresh: {},
  Refreshed: {},
  RefreshFailed: { message: Schema.String },
})

export class RefreshShows extends Command.Service<RefreshShows>()("concert-list/RefreshShows", {
  success: ListMessage,
  invalidates: () => [ShowsTag, ReviewTag, LibraryTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () =>
        client.concerts.refreshShows().pipe(
          Effect.match({
            onSuccess: () => ListMessage.Refreshed(),
            onFailure: (error) => ListMessage.RefreshFailed({ message: String(error) }),
          }),
        )
    }),
  )
}

export const ListPageNoDeps = Html.component({
  name: "ListPage",
  model: Schema.Struct({
    months: Schema.Number,
    maxDistanceKm: Schema.Number,
    search: Schema.String,
    includeFestivals: Schema.Boolean,
    includeCancelled: Schema.Boolean,
    radiusInitialized: Schema.Boolean,
  }),
  message: ListMessage,
  queries: {
    shows: {
      query: ListShows,
      args: ({ model }) => ({
        months: model.months,
        maxDistanceKm: model.maxDistanceKm,
        search: model.search,
        includeFestivals: model.includeFestivals,
        includeCancelled: model.includeCancelled,
      }),
      debounce: "250 millis",
    },
    status: {
      query: StatusQuery,
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? ListMessage.LoadedRadius({ radiusKm: result.value.radiusKm })
          : undefined,
    },
  },
}).make({
  init: () => ({
    months: 12,
    maxDistanceKm: defaultSettings().radiusKm,
    search: "",
    includeFestivals: true,
    includeCancelled: false,
    radiusInitialized: false,
  }),
  update: {
    UpdatedSearch: ($, { search }) => $.evolve({ search }),
    UpdatedMonths: ($, { months }) => $.evolve({ months }),
    UpdatedDistance: ($, { maxDistanceKm }) => $.evolve({ maxDistanceKm, radiusInitialized: true }),
    ToggledFestivals: ($, { includeFestivals }) => $.evolve({ includeFestivals }),
    ToggledCancelled: ($, { includeCancelled }) => $.evolve({ includeCancelled }),
    LoadedRadius: ($, { radiusKm }) =>
      $.model.radiusInitialized ? $.model : $.evolve({ maxDistanceKm: radiusKm, radiusInitialized: true }),
    PressedRefresh: ($) => $.run(RefreshShows.make()),
    Refreshed: ($) => $.model,
    RefreshFailed: ($) => $.model,
  },
  view: (h, model) =>
    h.main.class("page").children(
      h.div.class("filters").children(
        h.div.class("filter-row").children(
          h.label.class("field grow").children(
            h.span("Search"),
            h.input
              .attr("type", "search")
              .attr("placeholder", "Artist, venue, city")
              .value(model.search)
              .on("input", ({ value }) => ListMessage.UpdatedSearch({ search: value })),
          ),
          h.label.class("field").children(
            h.span("Window"),
            h.select
              .value(String(model.months))
              .on("change", ({ value }) => ListMessage.UpdatedMonths({ months: Number(value) }))
              .children(
                h.option.attr("value", "3").children("3 months"),
                h.option.attr("value", "6").children("6 months"),
                h.option.attr("value", "12").children("12 months"),
              ),
          ),
          h.button
            .class("refresh")
            .disabled(h.isRunning(RefreshShows))
            .on("click", ListMessage.PressedRefresh())
            .children(h.isRunning(RefreshShows) ? "Refreshing…" : "Refresh"),
        ),
        h.div.class("filter-row").children(
          h.label.class("field grow").children(
            h.span(`Within ${model.maxDistanceKm} km`),
            h.input
              .attr("type", "range")
              .attr("min", "10")
              .attr("max", "250")
              .attr("step", "10")
              .value(String(model.maxDistanceKm))
              .on("input", ({ value }) => ListMessage.UpdatedDistance({ maxDistanceKm: Number(value) })),
          ),
          h.label.class("toggle").children(
            h.input
              .attr("type", "checkbox")
              .checked(model.includeFestivals)
              .on("change", ({ checked }) => ListMessage.ToggledFestivals({ includeFestivals: checked })),
            "Festivals",
          ),
          h.label.class("toggle").children(
            h.input
              .attr("type", "checkbox")
              .checked(model.includeCancelled)
              .on("change", ({ checked }) => ListMessage.ToggledCancelled({ includeCancelled: checked })),
            "Cancelled",
          ),
        ),
      ),
      AsyncResult.match(h.queries.shows, {
        onInitial: ({ waiting }) =>
          h.p.class("state").children(waiting ? "Updating shows…" : "Loading shows…"),
        onFailure: () =>
          h.div.class("state error").attr("role", "alert").children(
            h.p("Could not load shows. Check the API process and the data source."),
          ),
        onSuccess: ({ value, waiting }) => {
          const groups = groupByDay(value.shows)
          return h.div.class(waiting ? "results is-waiting" : "results").children(
            h.p.class("result-count").children(
              `${value.shows.length} show${value.shows.length === 1 ? "" : "s"} near ${value.meta.cityName} · within ${value.meta.radiusKm} km`,
            ),
            groups.length === 0
              ? h.div.class("state empty").children(
                  h.p(
                    value.meta.pendingReviews > 0
                      ? "No shows yet. Some artists still need review."
                      : `No shows coming up near ${value.meta.cityName} within ${value.meta.radiusKm} km.`,
                  ),
                  value.meta.pendingReviews > 0 &&
                    h.a.class("button-link").attr("href", "/review").children(
                      `Review ${value.meta.pendingReviews} artist${value.meta.pendingReviews === 1 ? "" : "s"}`,
                    ),
                )
              : h.div.children(
                  ...groups.map((group) =>
                    h.section.class("day").key(group.date).children(
                      h.h2.class("day-heading").children(formatDay(group.date)),
                      h.ul.class("shows").children(
                        ...group.items.map((show) => ShowRow(h, show)),
                      ),
                    ),
                  ),
                ),
            h.footer.class("page-footer").children(
              h.p(value.meta.sourceNote),
              value.meta.hiddenNoVenue > 0 &&
                h.p.class("muted").children(
                  `${value.meta.hiddenNoVenue} show${value.meta.hiddenNoVenue === 1 ? "" : "s"} could not be located and are excluded.`,
                ),
            ),
          )
        },
      }),
    ),
})

export const ListPage = ListPageNoDeps.pipe(Component.provide(RefreshShows.layer))
