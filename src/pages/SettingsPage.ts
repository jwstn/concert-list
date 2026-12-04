import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { searchCities } from "../domain/cities.ts"
import { Settings, defaultSettings } from "../domain/Settings.ts"
import { AppSettings, LibraryTag, ReviewTag, SettingsTag, ShowsTag, StatusQuery } from "../concerts/queries.ts"
import { ConcertsClient } from "../concerts/services/ConcertsClient.ts"

export const SettingsMessage = UiSchema.TaggedEnum({
  UpdatedCityQuery: { query: Schema.String },
  SelectedCity: { cityId: Schema.String },
  UpdatedRadius: { radiusKm: Schema.Number },
  Loaded: { cityId: Schema.String, radiusKm: Schema.Number },
  PressedSave: {},
  PressedSync: {},
  PressedReset: {},
  Saved: {},
  Synced: {},
  Reset: {},
  Failed: { message: Schema.String },
})

const success = () => SettingsMessage.Saved()
const failure = (error: unknown) => {
  console.error("settings command failed", error)
  return SettingsMessage.Failed({ message: String(error) })
}

class SaveSettings extends Command.Service<SaveSettings>()("concert-list/SaveSettings", {
  args: { cityId: Schema.String, radiusKm: Schema.Number },
  success: SettingsMessage,
  invalidates: () => [SettingsTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return (args) =>
        client.concerts
          .updateSettings({ payload: new Settings({ cityId: args.cityId, radiusKm: args.radiusKm }) })
          .pipe(Effect.match({ onSuccess: success, onFailure: failure }))
    }),
  )
}

class SyncLibrary extends Command.Service<SyncLibrary>()("concert-list/SyncLibrary", {
  success: SettingsMessage,
  invalidates: () => [LibraryTag, ReviewTag, ShowsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () =>
        client.concerts.syncLibrary().pipe(
          Effect.match({ onSuccess: () => SettingsMessage.Synced(), onFailure: failure }),
        )
    }),
  )
}

class ResetData extends Command.Service<ResetData>()("concert-list/ResetData", {
  success: SettingsMessage,
  invalidates: () => [LibraryTag, ReviewTag, ShowsTag, SettingsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ConcertsClient
      return () =>
        Effect.suspend(() =>
          typeof window !== "undefined" && window.confirm("Delete all local data and log out?")
            ? client.concerts.resetData().pipe(
                Effect.match({ onSuccess: () => SettingsMessage.Reset(), onFailure: failure }),
              )
            : Effect.succeed(SettingsMessage.Reset()),
        )
    }),
  )
}

export const SettingsPageNoDeps = Html.component({
  name: "SettingsPage",
  model: Schema.Struct({
    cityId: Schema.String,
    radiusKm: Schema.Number,
    cityQuery: Schema.String,
    loaded: Schema.Boolean,
    error: Schema.String,
  }),
  message: SettingsMessage,
  queries: {
    settings: {
      query: AppSettings,
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? SettingsMessage.Loaded({ cityId: result.value.cityId, radiusKm: result.value.radiusKm })
          : undefined,
    },
    status: { query: StatusQuery, args: () => ({}) },
  },
}).make({
  init: () => ({ ...defaultSettings(), cityQuery: "", loaded: false, error: "" }),
  update: {
    UpdatedCityQuery: ($, { query }) => $.evolve({ cityQuery: query }),
    SelectedCity: ($, { cityId }) => $.evolve({ cityId }),
    UpdatedRadius: ($, { radiusKm }) => $.evolve({ radiusKm }),
    Loaded: ($, { cityId, radiusKm }) =>
      $.model.loaded ? $.model : $.evolve({ cityId, radiusKm, loaded: true }),
    PressedSave: ($) => $.run(SaveSettings.make({ cityId: $.model.cityId, radiusKm: $.model.radiusKm })),
    PressedSync: ($) => $.run(SyncLibrary.make()),
    PressedReset: ($) => $.run(ResetData.make()),
    Saved: ($) => $.evolve({ error: "" }),
    Synced: ($) => $.evolve({ error: "" }),
    Reset: ($) => $.evolve({ error: "" }),
    Failed: ($, { message }) => $.evolve({ error: message }),
  },
  view: (h, model) => {
    const options = searchCities(model.cityQuery, 20)
    return h.main.class("page").children(
      h.h1("Settings"),
      model.error !== "" && h.p.class("state error").attr("role", "alert").children(model.error),
      h.section.class("card").children(
        h.h2("Home"),
        h.label.class("field").children(
          h.span("Search cities"),
          h.input
            .attr("type", "search")
            .attr("placeholder", "Cologne, Bonn, Düsseldorf…")
            .value(model.cityQuery)
            .on("input", ({ value }) => SettingsMessage.UpdatedCityQuery({ query: value })),
        ),
        h.label.class("field").children(
          h.span("City"),
          h.select
            .value(model.cityId)
            .on("change", ({ value }) => SettingsMessage.SelectedCity({ cityId: value }))
            .children(
              ...options.map((city) =>
                h.option.key(city.id).attr("value", city.id).children(
                  `${city.name}${city.region === null ? "" : `, ${city.region}`}${city.country === "DE" ? "" : ` (${city.country})`}`,
                ),
              ),
            ),
        ),
        h.label.class("field").children(
          h.span(`Radius: ${model.radiusKm} km`),
          h.input
            .attr("type", "range")
            .attr("min", "10")
            .attr("max", "250")
            .attr("step", "10")
            .value(String(model.radiusKm))
            .on("input", ({ value }) => SettingsMessage.UpdatedRadius({ radiusKm: Number(value) })),
        ),
        h.button
          .disabled(h.isRunning(SaveSettings))
          .on("click", SettingsMessage.PressedSave())
          .children(h.isRunning(SaveSettings) ? "Saving…" : "Save and refresh"),
      ),
      h.section.class("card").children(
        h.h2("Spotify"),
        AsyncResult.match(h.queries.status, {
          onInitial: () => h.p.class("muted").children("Checking Spotify…"),
          onFailure: () => h.p.class("muted").children("Could not read Spotify status."),
          onSuccess: ({ value }) =>
            h.div.children(
              h.p.children(
                value.needsReauth || !value.librarySyncedAt
                  ? "Not authenticated. Authorize on the desktop."
                  : `Library synced ${value.librarySyncedAt}.`,
              ),
              h.p.class("muted").children(
                value.demoMode
                  ? "Demo data is active. Add a Ticketmaster API key for live shows."
                  : value.sourceNote,
              ),
              h.div.class("button-row").children(
                h.a.class("button-link").attr("href", "/auth/login").children("Re-authorize"),
                h.button
                  .disabled(h.isRunning(SyncLibrary))
                  .on("click", SettingsMessage.PressedSync())
                  .children(h.isRunning(SyncLibrary) ? "Syncing…" : "Sync library"),
                h.a.class("button-link secondary").attr("href", "/auth/logout").children("Log out"),
              ),
            ),
        }),
      ),
      h.section.class("card").children(
        h.h2("About"),
        h.p.class("muted").children("Concert List 0.1.0 · Effect 4.2 · Effect UI"),
        h.p.children(
          h.a
            .attr("href", "https://github.com/jwstn/concert-list/blob/main/docs/runbook.md")
            .attr("target", "_blank")
            .attr("rel", "noopener noreferrer")
            .children("Runbook"),
        ),
      ),
      h.section.class("card danger").children(
        h.h2("Local data"),
        h.p.class("muted").children(
          "Deletes the SQLite database and the stored Spotify token. You will need to authorize again.",
        ),
        h.button
          .disabled(h.isRunning(ResetData))
          .on("click", SettingsMessage.PressedReset())
          .children(h.isRunning(ResetData) ? "Resetting…" : "Reset local data"),
      ),
    )
  },
})

export const SettingsPage = SettingsPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(SaveSettings.layer, SyncLibrary.layer, ResetData.layer),
  ),
)
