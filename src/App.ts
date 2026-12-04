import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "./routes.ts"
import { Banners, Timestamps } from "./concerts/components.ts"
import {
  AppSettings,
  ConcertsClientLayer,
  LibraryTag,
  ListShows,
  ReviewQueue,
  ReviewTag,
  ShowsTag,
  StatusQuery,
} from "./concerts/queries.ts"
import { ConcertsClient } from "./concerts/services/ConcertsClient.ts"
import { ListPage } from "./pages/ListPage.ts"
import { ReviewPage } from "./pages/ReviewPage.ts"
import { SettingsPage } from "./pages/SettingsPage.ts"

const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  DismissedNotice: {},
  PressedRefresh: {},
  Refreshed: {},
  RefreshFailed: { message: Schema.String },
})

class RefreshApp extends Command.Service<RefreshApp>()("concert-list/RefreshApp", {
  success: AppMessage,
  invalidates: () => [ShowsTag, LibraryTag, ReviewTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () =>
        client.concerts.refreshShows().pipe(
          Effect.match({
            onSuccess: () => AppMessage.Refreshed(),
            onFailure: (error) => AppMessage.RefreshFailed({ message: String(error) }),
          }),
        )
    }),
  )
}

const AppNoDeps = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute, noticeDismissed: Schema.Boolean }),
  message: AppMessage,
  queries: {
    status: { query: StatusQuery, args: () => ({}) },
  },
}).make({
  init: ($) => ({ route: $.props.route, noticeDismissed: false }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route }),
    DismissedNotice: ($) => $.evolve({ noticeDismissed: true }),
    PressedRefresh: ($) => $.run(RefreshApp.make()),
    Refreshed: ($) => $.model,
    RefreshFailed: ($) => $.model,
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route: AppRoute) => AppMessage.ChangedRoute({ route })),
  ],
  view: (h, model) => {
    const pending = AsyncResult.isSuccess(h.queries.status) ? h.queries.status.value.pendingReviews : 0
    return h.div.class("app").children(
      h.header.class("site-header").children(
        h.a.class("brand").attr("href", AppRoute.List.href()).children("Concerts"),
        h.button
          .class("header-refresh")
          .disabled(h.isRunning(RefreshApp))
          .on("click", AppMessage.PressedRefresh())
          .children(h.isRunning(RefreshApp) ? "Refreshing…" : "Refresh"),
        h.nav.class("nav").children(
          h.a.class(model.route._tag === "List" ? "active" : "").attr("href", AppRoute.List.href()).children("List"),
          h.a.class(model.route._tag === "Review" ? "active" : "").attr("href", AppRoute.Review.href()).children(
            "Review",
            pending > 0 && h.span.class("nav-badge").children(String(pending)),
          ),
          h.a.class(model.route._tag === "Settings" ? "active" : "").attr("href", AppRoute.Settings.href()).children("Settings"),
        ),
      ),
      AsyncResult.match(h.queries.status, {
        onInitial: () => null,
        onFailure: () => null,
        onSuccess: ({ value }) =>
          h.div.children(
            h.div.class("status-strip").children(
              Timestamps(h, value),
              value.demoMode && h.span.class("demo-badge").children("Demo data"),
            ),
            ...Banners(h, value, (label) =>
              h.a.attr("href", AppRoute.Review.href()).children(label),
            ),
            value.unreadablePlaylists.length > 0 &&
              !model.noticeDismissed &&
              h.div.class("notice").children(
                h.div.children(
                  h.strong("Some followed playlists cannot be read. "),
                  `Spotify only exposes tracks of playlists you own or collaborate on: ${value.unreadablePlaylists
                    .map((playlist) => playlist.name)
                    .join(", ")}. Create a copy in Spotify to include them.`,
                ),
                h.button
                  .class("close")
                  .on("click", AppMessage.DismissedNotice())
                  .children("Dismiss"),
              ),
          ),
      }),
      AppRoute.match(model.route, {
        List: () => ListPage(h, {}),
        Review: () => ReviewPage(h, {}),
        Settings: () => SettingsPage(h, {}),
        NotFound: () =>
          h.main.class("page").children(
            h.h1("Not found"),
            h.a.attr("href", AppRoute.List.href()).children("Back to concerts"),
          ),
      }),
    )
  },
})

const AppLive = Layer.mergeAll(
  ListShows.layer,
  StatusQuery.layer,
  ReviewQueue.layer,
  AppSettings.layer,
  RefreshApp.layer,
).pipe(Layer.provideMerge(ConcertsClientLayer))

export const App = AppNoDeps.pipe(Component.provide(AppLive))
