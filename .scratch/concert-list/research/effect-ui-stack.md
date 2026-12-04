# Effect UI + Effect v4.2: buildable stack notes for `concert-list`

**Researched:** 2026-12-04 · **Target:** a small, local-first, full-stack TypeScript app (concert list with search/filter), served to a phone on the LAN.

---

## Headline conclusion

Effect UI is real, buildable, and now ships **inside `effect` itself**: `effect@4.2.0` (published 2026-12-02) exports `effect/ui`, `effect/ui/html`, `effect/ui/kit`, `effect/ui/testing` and `effect/ui/html/testing`. The standalone `@effect/ui` package is still **not on npm** (404), and the launch article's pkg.pr.new snapshot instructions still work, but they are no longer the path you should take for a new app on 4.2.0. For this project: pin **`effect@4.2.0` exactly**, build a client-only SPA with `BrowserHost.mount`, run a separate Node `HttpApi` server, proxy `/api` through Vite, persist to a JSON file behind a service, and skip SSR/prerendering for v1. That gives a same-origin phone-friendly dev setup with the least preview-API surface. Expect API churn: the UI is marked experimental/unstable and may change in minor releases.

---

## Method & sources

Primary sources read on **2026-12-04**:

- Launch article: <https://ui.effect.website/article.md> (published 2026-11-26, updated 2026-11-27)
- Repo README: <https://github.com/Effect-TS/ui#readme>
- Full guide: <https://github.com/Effect-TS/ui/blob/main/LLMS.md>
- Effect 4.2.0 changelog: <https://github.com/Effect-TS/effect/blob/main/packages/effect/CHANGELOG.md>
- Effect package exports: <https://github.com/Effect-TS/effect/blob/main/packages/effect/package.json>
- Effect UI source (current): <https://github.com/Effect-TS/effect/tree/main/packages/effect/src/ui>
- Effect's own UI docs/examples: <https://github.com/Effect-TS/effect/tree/main/ai-docs/src/90_ui>
- `domains` full-stack example: <https://github.com/Effect-TS/ui/tree/main/examples/domains>
- Effect v4 docs: <https://effect.website/docs/v4>
- Vite 8 server/preview options: <https://vite.dev/config/server-options>, <https://vite.dev/config/preview-options>

Registry checks (2026-12-04):

- `effect` latest = **4.2.0**, published **2026-12-02T04:38:43Z**
- `@effect/ui` = **HTTP 404** on the npm registry
- `@effect/ui-kit` = **HTTP 404**
- `@effect/ui-devtools` = **4.2.0** (published 2026-12-02)
- `@effect/ui-native`, `@effect/ui-opentui` = **4.2.0**
- `@effect/vitest` = **4.2.0**, peer `effect ^4.2.0`, `vitest >=5.0.0 <6.0.0`
- `@effect/platform-node` = **4.2.0**
- `@effect/sql-sqlite-node` = **4.2.0**; `@effect/sql` latest is **0.52.1** (v3 line)
- `vite` = **8.4.1** (Node `^20.19.0 || >=22.12.0`)
- `vitest` = **5.1.2** (Node `^22.12.0 || ^24.0.0 || >=26.0.0`)
- `typescript` = **7.0.2**

Local verification performed for this note:

- Downloaded and inspected the published `effect@4.2.0` tarball (`dist/ui/**`, `dist/ui/kit/**`, `dist/ui/html/**`).
- Compiled the snippets below with **TypeScript 7.0.2** against `effect@4.2.0` using `strict` + `exactOptionalPropertyTypes`.
- Ran the `HttpApi` server on Node 24.22.3 and called it with the generated `HttpApiClient`; verified `/api/concerts?search=ali&genre=` returned the expected JSON.
- Compiled and ran a JSON-file-backed `Concerts` service through the same API.

Labels used below: **[Docs]**, **[Source]**, **[Verified locally]**, **[Inference]**, **[Recommendation]**.

---

## 1. Starting a new app today

### 1.1 The install story changed on 2026-12-02

**[Source]** The 4.2.0 changelog says:

> Add `effect/ui`, a UI library built on Effect, moved here from the Effect-TS/ui repository. Its API is unstable and may change in minor releases.
>
> - `effect/ui`: components, views, commands, queries and routing.
> - `effect/ui/html`: the DOM host, server rendering, hydration and Vite plugins.
> - `effect/ui/kit`: headless, accessible components such as Dialog, Menu, Select and Tabs.
> - `effect/ui/testing` and `effect/ui/html/testing`: test hosts and helpers.

**[Source]** The published `effect@4.2.0` package map contains:

```json
"./ui": "./src/ui/index.ts",
"./ui/testing": "./src/ui/testing/index.ts",
"./ui/html": "./src/ui/html/index.ts",
"./ui/html/testing": "./src/ui/html/testing/index.ts",
"./ui/kit": "./src/ui/kit/index.ts",
"./ui/html/HtmlServerHttp": "./src/ui/html/HtmlServerHttp.ts",
"./ui/html/HtmlServerVite": "./src/ui/html/HtmlServerVite.ts",
"./ui/html/HtmlServerViteDocument": { "types": "./src/ui/html/HtmlServerViteDocument.d.ts" }
```

(Paths shown as the source entry points; the published tarball has the corresponding `dist/ui/**` files and `.d.ts`.)

**[Source]** `@effect/ui` on npm is still 404, and the launch article still says "Effect UI isn't on npm yet" and gives pkg.pr.new URLs. The snapshot tarball's `package.json` is `version: "0.0.0"`, peer `effect: "^4.1.4"`.

**Implication:** the article's snapshot commands are valid for the standalone repo, but installing them alongside `effect@4.2.0` gives you two copies of Effect UI (one via `@effect/ui`, one via `effect/ui`). Pick one. For a new app on 4.2.0, use `effect/ui`.

### 1.2 Recommended install commands (effect 4.2.0, built-in UI)

```sh
# scaffold (new directory; this repo already exists)
pnpm create vite concert-list --template vanilla-ts --no-interactive
cd concert-list

# runtime
pnpm add effect@4.2.0

# dev toolchain
pnpm add -D vite@^8.4.1 typescript@^7.0.2 \
  vitest@^5.1.2 @effect/vitest@4.2.0 happy-dom @types/node

# server (separate Node process; recommended v1)
pnpm add @effect/platform-node@4.2.0

# optional: SQLite instead of JSON
# pnpm add @effect/sql-sqlite-node@4.2.0

# optional: DevTools overlay + Vite plugin (npm package, not a snapshot)
# pnpm add -D @effect/ui-devtools@4.2.0
```

Why exact `effect@4.2.0`:

- The changelog says the UI API "may change in minor releases", so `^4.2.0` is not a stability promise for `effect/ui`.
- The 4.2.0 release is days old; pinning + committing `pnpm-lock.yaml` makes upgrades deliberate. **[Recommendation]**

Do **not** add `@effect/ui` or `@effect/ui-kit` when using `effect/ui`. They are not on npm and would duplicate the framework. `@effect/ui-devtools` *is* on npm at 4.2.0 and is optional.

### 1.3 Snapshot builds (only if you need pre-release code)

**[Docs]** The article gives:

```sh
pnpm add effect \
  @effect/ui@https://pkg.pr.new/Effect-TS/ui/@effect/ui@main \
  @effect/ui-kit@https://pkg.pr.new/Effect-TS/ui/@effect/ui-kit@main
```

Pin a commit instead of `main` for reproducibility:

```sh
pnpm add effect \
  @effect/ui@https://pkg.pr.new/Effect-TS/ui/@effect/ui@<short-sha> \
  @effect/ui-kit@https://pkg.pr.new/Effect-TS/ui/@effect/ui-kit@<short-sha>
```

**[Docs]** pnpm will warn about unmet `@effect/*` peers because a URL does not satisfy `^0.0.0`; the article says to ignore it. **[Verified]** The snapshot endpoint responds `200` with a gzip tarball; `package.json` is `0.0.0`, peer `effect ^4.1.4`.

**Risk:** snapshots are per-commit, have no semver, and the standalone `@effect/ui` may be ahead of or behind the version embedded in `effect@4.2.0`. Do not mix them. **[Recommendation]**

### 1.4 Vite config

#### Recommended v1: client-only SPA + separate API

```ts
// vite.config.ts
import { defineConfig } from "vite"

export default defineConfig({
  server: {
    host: true,          // 0.0.0.0 — phone can reach it
    port: 5173,
    strictPort: true,
    proxy: {
      // same-origin /api from the phone; Vite proxies from the laptop
      "/api": "http://127.0.0.1:3000"
    }
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:3000"
    }
  }
})
```

No Effect Vite plugin is needed for this path. `server.proxy` and `preview.proxy` are standard Vite 8 options. **[Source]** <https://vite.dev/config/server-options#server-proxy>, <https://vite.dev/config/preview-options#preview-proxy>

#### Optional later: SSR/prerender with `HtmlServerVite`

```ts
// vite.config.ts
import { plugin as htmlServer } from "effect/ui/html/HtmlServerVite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [
    htmlServer({ entry: "/src/entry.server.ts" })
    // optional: DevToolsVite.plugin() from "@effect/ui-devtools/node"
  ],
  // If a component library also imports effect/ui, make sure it loads
  // the same `effect` copy as the app:
  ssr: { noExternal: ["effect"] }
})
```

**[Source]** `HtmlServerVite.plugin` documentation:

- In dev, Vite answers module/asset/`/@vite` requests first, and every other request goes to the server entry.
- In a build, it builds the client, then the server entry, prerenders each path in the server entry's `prerender` export, and can emit a production web handler with `serverOutDir`.
- `vite build --watch` is **not supported** and fails before building.
- Do not put `effect/ui` in a manual vendor chunk; lazy-page framework modules can move back into the initial load.
- With another package that imports `effect/ui`, add it to `ssr.noExternal` too, or it loads a second copy of `effect`.

The `domains` example's config is the canonical small setup:

```ts
import { DevToolsVite } from "@effect/ui-devtools/node"
import { plugin as htmlServer } from "@effect/ui/html/HtmlServerVite"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [
    tailwindcss(),
    htmlServer({ entry: "/src/entry.server.ts" }),
    DevToolsVite.plugin()
  ]
})
```

### 1.5 `tsconfig.json`

**[Docs]** Effect UI requires `strict` and `exactOptionalPropertyTypes`. Without the latter, some component types infer too widely and mounting fails to type-check.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noEmit": true,
    "skipLibCheck": true,
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "types": ["vite/client", "node"]
  },
  "include": ["src", "vite.config.ts"]
}
```

Notes:

- `types: ["node"]` only for the server/entry files; a pure client project can drop it.
- `allowImportingTsExtensions` matches the examples' `.ts` import style.
- For the SSR virtual document types, add `"effect/ui/html/HtmlServerViteDocument"` to `compilerOptions.types` (the docs use a triple-slash reference in the entry file instead). **[Source]** `HtmlServerVite` JSDoc.
- If you use the repo's stricter base config, `rewriteRelativeImportExtensions` and `erasableSyntaxOnly` keep Node/Vite happy with `.ts` specifiers.

### 1.6 Project layout

The current Effect docs recommend one fixed set of folders plus feature "slices":

```text
src/
  App.ts                       // root component
  routes.ts                    // Route.union
  main.ts                      // browser entry; platform Layers only
  domain/
    Concert.ts                 // Schema + types + domain errors
    ConcertsApi.ts             // shared HttpApi contract
  concerts/                    // a slice: service + queries + components
    services/Concerts.ts
    queries/ListConcerts.ts
    components/ConcertFilters.ts
  components/                  // shared, slice-free components
  kit/                         // local headless primitives
  pages/
    ConcertsPage.ts            // "/"
  server/
    ConcertsApiLive.ts         // HttpApi handlers
  server.ts                    // Node entry (v1, separate process)
  styles.css
index.html
vite.config.ts
tsconfig.json
package.json
```

**[Source]** `ai-docs/src/90_ui/02_composition/70_project-structure.ts`: `domain`, `services`, `queries`, `components`, `pages`, `App.ts`; imports point one way (`domain ← services ← queries ← components ← pages ← App`); a slice holds its service/queries/components; `domain` imports only `domain` and packages.

For this app, a single `concerts/` slice is enough. Add `pages/ConcertDetail.ts` and a route only when there is a detail view.

### 1.7 Dev/build commands

#### Recommended v1 (two processes)

`package.json`:

```json
{
  "type": "module",
  "scripts": {
    "dev": "concurrently -k -n web,api \"pnpm dev:web\" \"pnpm dev:api\"",
    "dev:web": "vite --host",
    "dev:api": "tsx watch src/server.ts",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host",
    "test": "vitest --run"
  },
  "devDependencies": {
    "concurrently": "^9.2.1",
    "tsx": "^4.20.6"
  }
}
```

- `pnpm dev:web` → Vite on `5173`, LAN-accessible.
- `pnpm dev:api` → Node `HttpApi` on `3000`.
- Phone loads `http://<laptop-ip>:5173`; `/api/*` is proxied to `127.0.0.1:3000`.
- `pnpm build` type-checks then builds the static client.
- `pnpm preview --host` serves the built client and proxies `/api` via `preview.proxy`.

If you prefer Node's built-in type stripping (Node 24.22 supports it), `node --watch --experimental-strip-types src/server.ts` works for erasable TS, but `tsx watch` is less surprising for a project with decorators/`Schema.Class`. **[Inference]**

#### Optional SSR (one process)

```json
{
  "scripts": {
    "dev": "vite --host",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host"
  }
}
```

With `HtmlServerVite.plugin`, `vite dev` runs both the browser and the server entry. `vite build` prerenders. For a deployable Node handler, add `serverOutDir` and serve the client `outDir` first, then the emitted handler.

---

## 2. The Effect UI model

### 2.1 Component = Model + Message + `init` + `update` + `view`

**[Docs]** A component is a small Elm Architecture program:

```ts
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const CounterMessage = UiSchema.TaggedEnum({
  ClickedAdd: { amount: Schema.Number },
  ClickedReset: {}
})

export const Counter = Html.component({
  name: "Counter",
  props: Schema.Struct({ label: Schema.String }),
  model: Schema.Struct({ count: Schema.Number }),
  message: CounterMessage
}).make({
  init: ($) => ({ count: 0 }),
  update: {
    ClickedAdd: ($, { amount }) => $.evolve({ count: (n) => n + amount }),
    ClickedReset: ($) => $.evolve({ count: 0 })
  },
  view: (h, model) =>
    h.div(
      h.span(h.props.label),
      h.output.attr("role", "status").children(String(model.count)),
      h.button
        .on("click", CounterMessage.ClickedAdd({ amount: 1 }))
        .children("+1"),
      h.button
        .on("click", CounterMessage.ClickedReset())
        .children("Reset")
    )
})
```

Key points, all from the docs:

- `props` flow down; children answer through `events`/`onEmit`, not by parents sending messages.
- `update` handlers return the next Model or a "step": `$.evolve({...})`, `.run(Command)`, `.emit(Event)`, `.set(model)`.
- `$.evolve` keeps untouched fields and does not accept unions or class instances. Use `$.set` for a union/class Model.
- `h.isRunning(Command)` tells the view whether a Command run is in flight; no Model flag needed.
- `h.queries.<name>` in view and `$.queries.<name>` in `update` expose query results.
- `h.props`, `$.props`, `h.reads`, `$.reads`, `h.slots` are the other ambient inputs.

### 2.2 Command

**[Docs]** Two shapes:

```ts
import { Command, UiSchema } from "effect/ui"
import { Effect, Schema } from "effect"

const Message = UiSchema.TaggedEnum({
  RequestedSave: {},
  SucceededSave: { id: Schema.String },
  FailedSave: { reason: Schema.String }
})

// No services: Command.make
const WaitThenReset = Command.make("WaitThenReset", {}, () =>
  Effect.sleep("1 second").pipe(Effect.as(Message.RequestedSave()))
)

// With services: Command.Service, implemented by a Layer
class SaveConcert extends Command.Service<SaveConcert>()("concerts/SaveConcert", {
  args: { id: Schema.String },
  success: Message,
  mode: "queue",
  invalidates: () => [ConcertsTag]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const concerts = yield* Concerts
      return ({ id }) =>
        concerts.save(id).pipe(
          Effect.match({
            onSuccess: (id) => Message.SucceededSave({ id }),
            onFailure: (error) => Message.FailedSave({ reason: String(error) })
          })
        )
    })
  )
}
```

- `mode`: `"concurrent"`, `"switch"` (interrupt the earlier run), `"queue"` (wait).
- `group`: serialize runs within a group, e.g. per row id.
- `invalidates`: query tags to invalidate when the run exits.
- `optimistic`: patch query entries before the run settles.
- `Command.make` can only require framework services; anything else is a `Command.Service`. **[Source]** `src/ui/Command.ts` JSDoc.
- A Command belongs in the file of the component that runs it; share the service method, not the command, when two components write the same thing. **[Docs]**

### 2.3 Subscription

**[Docs]** A Subscription is a keyed Stream that runs while its key is listed:

```ts
import { Subscription, UiSchema } from "effect/ui"
import { Stream, Schema } from "effect"

const Message = UiSchema.TaggedEnum({ Ticked: {} })

subscriptions: ({ model }) => [
  model.live &&
    Subscription.make(
      "tick",
      Stream.tick("30 seconds").pipe(
        Stream.drop(1), // skip the immediate tick
        Stream.map(() => Message.Ticked())
      )
    )
]
```

Keyed form for dependencies:

```ts
Subscription.make("room", roomId, (id) =>
  messages(id).pipe(Stream.map((text) => Message.Received({ text })))
)
```

A false/undefined entry is skipped. The Stream starts when the key is present, not when `subscriptions` returns; it does not run on the server. **[Source]** `src/ui/Subscription.ts` JSDoc.

### 2.4 Query (args, staleTime, caching, AsyncResult)

**[Docs]** Declare a Query service once, attach a layer, list it on components:

```ts
import { Query } from "effect/ui"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"

export class ListConcerts extends Query.Service<ListConcerts>()("concerts/ListConcerts", {
  args: { search: Schema.String, genre: Schema.String },
  success: Schema.Array(Concert),
  error: Schema.String,
  staleTime: "30 seconds"       // required on Query.Service in 4.2
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* ConcertsClient
      return ({ search, genre }) =>
        client.concerts.list({ query: { search, genre } }).pipe(
          Effect.mapError((error) => String(error))
        )
    })
  )
}
```

Attach it:

```ts
queries: {
  concerts: {
    query: ListConcerts,
    args: ({ model }) => ({ search: model.search, genre: model.genre }),
    debounce: "250 millis"
  }
}
```

Semantics, all from the docs/source:

- **Cache key = Query + args.** Components asking for the same data share one fetch and one cache entry.
- **`staleTime` is required** on `Query.Service` in 4.2 (`readonly staleTime: Duration.Input`), not optional. Older article snippets that omit it will not type-check.
- A stale result stays on screen while the runtime refetches; `waiting: true` on a `Success` covers a refetch, changed args, and debounce.
- Superseded fetches are interrupted unless another watcher still needs them.
- `dropPrevious: true` shows `Initial` instead of the old result while new args load.
- `error` defaults to `Schema.Never`; `args` defaults to none.
- `queryMany` fetches one entry per args; `Query.InfiniteService` handles load-more; `Query.StreamService` backs an entry with a shared Stream (WebSocket/SSE) and closes it when unwatched.
- The cache never retries a failed fetch; retry inside the fetcher.
- A fetch in flight when the component unmounts continues and fills the cache.
- `onChange` returns a message only when `update` must react to a result; `undefined` skips dispatch.

View with `AsyncResult.match`:

```ts
AsyncResult.match(h.queries.concerts, {
  onInitial: ({ waiting }) => h.p(waiting ? "Searching..." : "Loading concerts..."),
  onFailure: () => h.p.attr("role", "alert").children("Could not load concerts."),
  onSuccess: ({ value, waiting }) =>
    h.ul.attr("aria-busy", `${waiting}`).children(
      value.map((concert) => h.li.key(concert.id).children(concert.artist))
    )
})
```

### 2.5 Provider (shared state)

**[Docs]** A Provider shares part of its Model with descendants:

```ts
const FiltersMessage = UiSchema.TaggedEnum({ RequestedReset: {} })

export const FiltersProvider = Html.component({
  name: "FiltersProvider",
  model: Schema.Struct({ genre: Schema.String }),
  message: FiltersMessage,
  shares: {
    value: ({ model }) => ({ genre: model.genre }),
    receives: ["RequestedReset"]
  }
}).make({
  init: () => ({ genre: "" }),
  update: {
    RequestedReset: ($) => $.evolve({ genre: "" })
  }
})
```

A reader lists the owner and reads it; a descendant can send to it without listing it:

```ts
const ResetMessage = UiSchema.TaggedEnum({ ClickedReset: {} })

export const ResetFiltersButton = Html.component({
  name: "ResetFiltersButton",
  model: Schema.Null,
  message: ResetMessage,
  reads: { filters: FiltersProvider }
}).make({
  init: () => null,
  update: {
    ClickedReset: ($) => $.send(FiltersProvider, FiltersMessage.RequestedReset())
  },
  view: (h) =>
    h.button
      .on("click", ResetMessage.ClickedReset())
      .children(`Reset ${h.reads.filters.genre}`)
})
```

- `shares.value` is the shared value; `shares.receives` lists the message tags descendants may send.
- A reader uses `reads: { filters: FilterProvider }` and `h.reads.filters`; `update` reads `$.reads`.
- Sending needs no `reads` entry, but the provider must be above the sender at mount.
- The owner's Model is the shared state; every change is logged and restored like any Model.
- Use a Provider when many depths need the same state (cart, toasts, theme). For a single page's search/filter, the Model or URL search params is simpler. **[Recommendation]**

### 2.6 Router (typed routes)

**[Docs]** Define routes with `Route.union` and `Route.make`:

```ts
import { Route } from "effect/ui"
import { Schema } from "effect"

export const AppRoute = Route.union({
  Concerts: Route.make("/", {
    search: { q: Schema.optional(Schema.String) }
  }),
  NotFound: Route.make("/*")
})
export type AppRoute = typeof AppRoute.Type
```

Root holds the route and follows the Router:

```ts
const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute }
})

export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage
}).make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route })
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route })
    )
  ],
  view: (h, model) =>
    AppRoute.match(model.route, {
      Concerts: () => ConcertsPage(h, {}),
      NotFound: () => h.main(h.h1("Not found"))
    })
})
```

Mount with the router Layer:

```ts
const Main = Layer.suspend(() =>
  BrowserHost.mount(App, Router.props(AppRoute), document.getElementById("app")!)
).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute }))
)
Layer.launch(Main).pipe(Effect.runFork)
```

- `Router.props(routes)` reads `{ route }` from the Router when the root mounts; it dies if the URL does not parse, so end the union with a `/*` catch-all.
- `Router.subscription(routes, heldRoute, fn)` delivers route changes.
- `BrowserRouter.layer` uses `window.history`; `layerHash` is for static hosting; `Router.memory` is for tests; `Router.static` is for the server.
- `Router.navigable(AppRoute)` adds `push`/`replace` Commands; `Route` constructors have `.href(...)` for links.
- A plain `<a href={AppRoute.Concerts.href()}>` is enough; the browser Router intercepts clicks on URLs the routes parse.
- `Router.patchSearch` updates URL search params without a full navigation.

**Verified locally:** a routed `App` + `ConcertsPage` + `BrowserRouter.layer` snippet compiled against 4.2.0.

### 2.7 `Component.provide` and `Component.lazy`

**`Component.provide`** gives services to a component and everything below it; TypeScript reports a missing service at compile time. Memoized Layers are built once per Env, shared by provides that resolve from the same Env, and closed when their last user unmounts. A stateful service (session, sync engine) is provided by the component that owns its lifetime, usually the root. **[Docs]** `LLMS.md`, `02_composition/20_providing-layers.ts`.

```ts
export const ConcertsPage = ConcertsPageNoDeps.pipe(
  Component.provide(
    ListConcerts.layer.pipe(Layer.provide(ConcertsClient.layer))
  )
)
```

Export the bare component as `ConcertsPageNoDeps` for tests that provide their own Layers.

**`Component.lazy`** loads a page in its own chunk:

```ts
const ConcertDetail = Component.lazy(
  "ConcertDetail",
  () => import("./pages/ConcertDetail.ts").then((m) => m.ConcertDetail)
)

// view
ConcertDetail(h, {
  key: id,
  props: { id },
  fallback: (result) =>
    h.p(result._tag === "Failure" ? "Couldn't load this page." : "Loading...")
})
```

- The `import()` must be the only reference to the module, or the page is pulled back into the entry chunk.
- `.preload()` starts the load early (e.g. link hover).
- Don't put `effect/ui` in a manual vendor chunk.
- A headless component or view function cannot be lazy; make it a page component first.

### 2.8 Html host and mounting

**[Docs]** `BrowserHost.mount(Component, props, element)` returns a `Layer`; the tree stays mounted while that Layer is built:

```ts
const Main = Layer.suspend(() =>
  BrowserHost.mount(App, Router.props(AppRoute), document.getElementById("app")!)
).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute })),
  Layer.provide(FetchHttpClient.layer)
)

Layer.launch(Main).pipe(Effect.runFork)
```

- `Layer.suspend` reads `document` when the Layer is built, not when the module is imported, so tests/other entries can import `Main`.
- `BrowserHost.mountEffect` returns the root when you need to read its Model or call `setProps`.
- `BrowserHost.defineElement` publishes a component as a custom element.
- `HtmlHydrate.hydrate(Component, props, element, state)` replaces `BrowserHost.mount` for server-rendered pages.
- The same component can run on the HTML host, the test host, OpenTUI (`@effect/ui-opentui`) or React Native (`@effect/ui-native`); the host is the platform-specific piece.

---

## 3. Full-stack: `HttpApi` + Effect UI

### 3.1 Define the contract once

**[Docs]** Keep the API definition separate from the server implementation so the client can import it without pulling in server code:

```ts
// src/domain/ConcertsApi.ts
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { Concert } from "./Concert.ts"

export class ConcertsApi extends HttpApi.make("concerts").add(
  HttpApiGroup.make("concerts").add(
    HttpApiEndpoint.get("list", "/api/concerts", {
      query: { search: Schema.String, genre: Schema.String },
      success: Schema.Array(Concert)
    })
  )
) {}
```

This is practical for a small app: **one shared file, no codegen**. The client imports `ConcertsApi` only; it must not import `server/ConcertsApiLive.ts`. The official `HttpApi` walkthrough says API definitions should always be separate from the server implementation so they can be shared without leaking server code. **[Source]** `ai-docs/src/51_http-server/10_basics.ts`.

### 3.2 Implement the server

```ts
// src/server/ConcertsApiLive.ts
import { Effect, Layer } from "effect"
import { HttpServer } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { ConcertsApi } from "../domain/ConcertsApi.ts"
import { Concerts } from "../concerts/services/Concerts.ts"

const ConcertsHandlers = HttpApiBuilder.group(
  ConcertsApi,
  "concerts",
  Effect.fn(function*(handlers) {
    const concerts = yield* Concerts
    return handlers.handle("list", ({ query }) => concerts.list(query))
  })
)

const Handlers = ConcertsHandlers.pipe(Layer.provide(Concerts.layer))

export const ConcertsApiLive = HttpApiBuilder.layer(ConcertsApi).pipe(
  Layer.provide([Handlers, HttpServer.layerServices])
)
```

**Verified locally:** this exact shape compiled, ran on Node 24, and returned filtered rows to the generated client. One layer gotcha: provide `Concerts.layer` to the *handler* layer before merging; putting both siblings in one `Layer.provide([...])` does not provide one sibling to another.

Node entry:

```ts
// src/server.ts
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Layer } from "effect"
import { HttpRouter } from "effect/http"
import { createServer } from "node:http"
import { ConcertsApiLive } from "./server/ConcertsApiLive.ts"

const port = 3000

const Main = HttpRouter.serve(ConcertsApiLive).pipe(
  Layer.provide(NodeHttpServer.layer(createServer, { port }))
)

Layer.launch(Main).pipe(NodeRuntime.runMain)
```

`NodeHttpServer.layer(createServer, { port })` binds all interfaces by default on this machine (`Listening on http://[::]:3000` in the run log), so a phone can reach it directly if needed. With the Vite proxy you only expose 5173.

### 3.3 Consume it from Effect UI

```ts
// src/concerts/services/ConcertsClient.ts
import { Context, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ConcertsApi } from "../../domain/ConcertsApi.ts"

export class ConcertsClient extends Context.Service<
  ConcertsClient,
  HttpApiClient.ForApi<typeof ConcertsApi>
>()("concerts/Client") {
  static readonly layer = Layer.effect(
    ConcertsClient,
    HttpApiClient.make(ConcertsApi)   // relative URLs; Vite proxies /api
  ).pipe(Layer.provide(FetchHttpClient.layer))
}
```

`HttpApiClient.make(api)` returns an **Effect** in 4.2, not a `Layer`; wrap it with `Layer.effect(Service, ...)`. It accepts an optional `baseUrl` and `transformClient`. With no `baseUrl`, the generated client uses relative URLs, which is exactly what you want in the browser behind a Vite proxy. The `domains` example does the same: `const client = yield* HttpApiClient.make(DomainsApi)`.

Then the Query from §2.4 uses `client.concerts.list({ query })`.

**Verified locally:** server on `:3000`, generated client with `baseUrl: "http://localhost:3000"` returned decoded `Concert` class instances.

### 3.4 SSR/prerender: what it is and whether you need it

**[Docs]** `HtmlServerVite.plugin({ entry })`:

- In `vite dev`, Vite serves modules/assets and sends every other request to the server entry.
- In `vite build`, it builds the client, then the server entry, using the client's `index.html` as the template; it requests each path in the server entry's `prerender` export and writes HTML files.
- With `serverOutDir`, it emits a web handler (`handler`/`dispose` from `HttpRouter.toWebHandler`) plus a declaration file.
- `index.html` holds the static shell and `<!--app-html-->` where the page goes; `document` from `virtual:effect/ui/document` fills it.

Minimal server entry:

```ts
// src/entry.server.ts
/// <reference types="effect/ui/html/HtmlServerViteDocument" />
import { layerHttp } from "effect/ui/html/HtmlServerHttp"
import { document } from "virtual:effect/ui/document"
import { Layer } from "effect"
import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"
import { ConcertsApiLive } from "./server/ConcertsApiLive.ts"
import { Concerts } from "./concerts/services/Concerts.ts"

export default Layer.mergeAll(
  ConcertsApiLive,
  layerHttp(App, {
    routes: AppRoute,
    budget: "300 millis",
    document
  })
).pipe(Layer.provide(Concerts.layer))

export const prerender = [AppRoute.Concerts.href()]
```

SSR constraints that matter:

- The server runs `init`, `update` and `view`, builds provided Layers, and fetches queries once per key in a per-request cache. It runs **no Command and no Subscription**; only queries fetch. Data that must be in the first HTML has to come from a component's `queries`. **[Source]** `09_server/10_server-rendering.ts`.
- Services provided to the `layerHttp` Layer are captured when the server starts and shared by every request. For per-request services (current user), call `HtmlServer.renderToHtml` from your own handler instead. **[Source]** `HtmlServerHttp` JSDoc.
- Hydration drops clicks/submits made before an instance adopts; typed field values are kept. **[Source]** `09_server/20_hydration.ts`.
- `vite build --watch` is unsupported.
- Components that import `effect/ui` from another package need `ssr.noExternal` so both load the same `effect` copy.

**Does it matter for a local app?** Not much. SSR buys first paint, SEO and shareable prerendered pages. A personal LAN concert list has no SEO need and a tiny JS bundle; the costs are hydration caveats, server-layer lifetime rules, and more config. **[Recommendation]** Skip SSR for v1. Add it later if you want one process or link previews.

### 3.5 How browser and server run in dev

There are two supported topologies:

| | Recommended v1: two processes | Optional: one Vite server |
|---|---|---|
| Web | `vite --host` on `:5173` | `vite --host` on `:5173` |
| API | `tsx watch src/server.ts` on `:3000` | server entry merged into `HtmlServerVite` |
| Browser → API | same-origin `/api`, Vite `server.proxy` | same-origin `/api`, server entry handles it |
| CORS | none | none |
| SSR | no | yes |
| Phone URL | `http://<laptop-ip>:5173` | `http://<laptop-ip>:5173` |
| Build | `vite build` + run API separately | `vite build` prerenders; optional web handler |
| Complexity | two processes, one proxy rule | one process, SSR rules |

The `domains` example is the canonical one-process setup: `vite.config.ts` has `htmlServer({ entry: "/src/entry.server.ts" })`, and `entry.server.ts` merges `DomainsApiLive` with `layerHttp(App, ...)`.

---

## 4. Serving to a phone on the LAN

**[Source]** Vite `server.host`:

- Default: `'localhost'`.
- Set `host: true` or `'0.0.0.0'` to listen on all addresses, including LAN.
- CLI: `--host` or `--host 0.0.0.0`.
- `server.allowedHosts` defaults to `[]`; localhost, `.localhost` names and **all IP addresses are allowed by default**. A custom hostname such as `macbook.local` must be added explicitly. Do not set `allowedHosts: true` (DNS rebinding risk).
- `server.port` defaults to 5173; set `strictPort: true` if the phone bookmark must keep the same port.
- `preview.host` and `preview.port` mirror the server options.

Practical checklist:

1. `server.host: true` (or `vite --host`).
2. `server.strictPort: true` so the URL does not jump to 5174.
3. Phone and laptop on the same Wi-Fi; laptop firewall allows 5173.
4. Use `http://<laptop-LAN-IP>:5173`, not `localhost`.
5. Keep API calls **relative** (`/api/...`) and proxy them. If you hardcode `http://localhost:3000` in the browser, the phone will call itself. **[Verified locally]** `HttpApiClient` with no `baseUrl` uses relative URLs; `domains` relies on this.
6. If you use a mDNS name (`*.local`) instead of an IP, add it to `server.allowedHosts`. If HMR cannot connect, set the WebSocket host explicitly; this is environment-dependent. **[Inference]**
7. If you skip the proxy and call the API directly on `:3000`, add CORS and use the laptop IP in the base URL. The proxy is simpler.

For the optional one-process SSR setup, the same Vite host settings apply; the server entry is inside Vite's dev server, so there is no separate binding to configure. `HtmlServerVite`'s `origin` option is for **prerender requests** (default `http://localhost`) and does not control the dev listener. **[Source]** `HtmlServerVite` Options JSDoc.

---

## 5. `@effect/ui-kit` / `effect/ui/kit`

**[Source]** `effect@4.2.0` ships **55** kit modules. The launch article lists the same 55. Count verified from `dist/ui/kit/*.js`: 55.

Full list:

> Accordion, AlertDialog, Autocomplete, Avatar, Button, Calendar, Checkbox, CheckboxGroup, Collapsible, Combobox, ContextMenu, DateField, DatePicker, Dialog, DirectionProvider, Dismissal, Drawer, Field, Fieldset, FileDrop, Form, Input, ListNavigation, Menu, Menubar, Meter, NavigationLinks, NavigationMenu, NumberField, OTPField, Popover, Positioning, PreviewCard, Progress, RadioGroup, RangeCalendar, ScrollArea, Select, Separator, Slider, SortableList, Swipe, Switch, Tabs, TimeField, Toast, Toaster, Toggle, ToggleGroup, Toolbar, Tooltip, Typeahead, VirtualGrid, VirtualKeyboard, VirtualList.

Of these, 48 are headless components and 6 are lower-level primitives: `Dismissal`, `ListNavigation`, `Positioning`, `Swipe`, `Typeahead`, `VirtualKeyboard`. The kit covers every Base UI component plus Calendar, RangeCalendar, DateField, DatePicker, TimeField, FileDrop, SortableList, NavigationLinks, VirtualList, VirtualGrid and DirectionProvider.

### Fits for a list/filter UI

| Need | Module | Notes |
|---|---|---|
| Search text | `Input` | Simple view function: `Input(h, { props: { value }, onUpdate })`. |
| Genre/venue filter | `Select` | Headless; controlled `open`, `items`, `value`, parts. Verbose for v1; a native `<select>` is fine. |
| Combo search | `Combobox`, `Autocomplete` | Headless; useful when the genre list is long or remote. |
| Price/date range | `Slider` | Headless; `value` number or number[], emits `Moved`/`Committed`. |
| Toggle filters | `Switch`, `Checkbox`, `CheckboxGroup`, `RadioGroup`, `ToggleGroup` | Headless; controlled props + `onToggle`/events. |
| Form layout/validation | `Field`, `Fieldset`, `Form` | Accessible labels/descriptions/errors; pairs with `Validation`. |
| Long list | `VirtualList`, `VirtualGrid` | Headless virtualization; use when rows exceed a few hundred. |
| Mobile filter sheet | `Dialog`, `Drawer`, `Popover` | Headless; controlled `open` + parts. |
| Feedback | `Toast`/`ToastProvider`, `Toaster` | `ToastProvider` owns toasts and shares state; `Toaster` is a service + relay for code outside the tree. |
| Chrome | `Button`, `Tabs`, `Toolbar`, `Separator`, `ScrollArea`, `NavigationLinks` | `Button` is a simple view function; the rest are headless. |

**Important:** kit components are **unstyled and mostly headless**. `Input` and `Button` are simple view functions; `Select`, `Switch`, `Slider`, `Dialog`, `VirtualList` require you to draw parts with your own `h` builders and style them. There is no styled component library. **[Recommendation]** For v1, use native `<input>`/`<select>` and kit `Button`/`Input`/`ToastProvider` where they earn their keep; add headless `Select`/`Switch`/`Slider` only when you want custom keyboard/ARIA behavior.

## 6. Testing

**[Docs]** Three levels:

### Story (pure `update` / Commands)

```ts
import { Story } from "effect/ui/testing"
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

it.effect("clears the filters", () =>
  Effect.gen(function*() {
    const story = yield* Story.make(ConcertsPage, {})
    story.given({ search: "alice", genre: "rock" })
      .send(ConcertsMessage.ClickedResetFilters())
    assert.strictEqual(story.model.search, "")
  }))
```

- `Story.make(Component, props)` mounts the logic without a view/host.
- `given(model)` supplies a starting Model; `send(message)` runs `update`; `expectExact(Command)` asserts the Command issued; `resolve(Command, message)` resolves it by hand.
- `story.model` is the Model after the last step.
- `Story.check` runs property tests over generated Message/Command sequences; `Story.explore` searches overlapping settlement orders for concurrency bugs.
- Query results can be supplied with `loaded("concerts", rows)` or `given(model, { concerts })`. **[Source]** `LLMS.md`.

### Scene (view without a browser)

```ts
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { it } from "@effect/vitest"
import { Effect } from "effect"

it.effect("filters the list", () =>
  Effect.gen(function*() {
    const scene = yield* HtmlScene.make(ConcertsPage, {})
    scene
      .given({ search: "", genre: "" })
      .click(HtmlLocator.role("button", { name: "Reset" }))
      .expect(HtmlLocator.role("status")).toHaveText("0 concerts")
  }))
```

- Drives the rendered view with locators (`role`, `label`, `text`).
- Resolves Commands by hand and can assert the intermediate "running" UI.
- Test host tree, no browser.

### Play (whole mounted tree)

```ts
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { it } from "@effect/vitest"
import { Effect, Layer } from "effect"

it.effect("types a search and sees results", () =>
  Effect.gen(function*() {
    const play = yield* HtmlPlay.make(ConcertsPage, {})
    yield* play.type(HtmlLocator.label("Search concerts"), "alice")
    yield* play.expect(HtmlLocator.text("Alice")).toExist()
  }).pipe(Effect.provide(TestHost.layer()))
)
```

- Mounts the component and children on `TestHost`; runs real Commands, Subscriptions and Query fetches against in-memory Layers.
- `play.click`, `play.type`, `play.press`, `play.expect`; after each step the test waits for the app to settle.
- `TestClock` controls time, so debounce/delays run instantly.
- Play and `ssr` tests need `TestHost.layer()`; a file that calls `ssr` also needs `// @vitest-environment happy-dom` at the top. **[Source]** README.
- `Case` names one state for a Play and the browser workbench; `ssr` renders on the server and hydrates.

### Practical strategy for `concert-list`

1. **Story tests** for every `update` branch and Command resolution: filter changes, reset, empty state, error state. Fast, no DOM.
2. **One Scene test** for the filter form: input/select emit the right messages, list renders, ARIA `aria-busy` toggles. This catches view wiring.
3. **One Play test** for the end-to-end flow with a fake `Concerts` Layer / `FetchHttpClient` stub: type a search, debounce elapses, results appear. This catches Query + Layer wiring.
4. **Server test** for the `HttpApi` handler and the JSON store: decode a fixture file, filter by genre/search, assert typed errors. Use `HttpApiTest` or call the service directly.
5. **No browser E2E** for v1. Add Playwright only if phone layout/gestures become a real risk.

No Vitest config is needed; `pnpm vitest` runs Stories/Scenes/Plays in Node. **[Source]** README.

## 7. Effect v4 backend pieces

### HttpApi

- Define `HttpApi.make(...).add(HttpApiGroup.make(...).add(HttpApiEndpoint.get(...)))`.
- Implement with `HttpApiBuilder.group(api, group, ...)` and `HttpApiBuilder.layer(api)`.
- Serve with `HttpRouter.serve(...)` + `NodeHttpServer.layer(createServer, { port })`; or `HttpRouter.toWebHandler(...)` for serverless.
- `HttpApiSchema.status(503)` sets an endpoint's error status; `HttpApiScalar.layer` adds docs.
- `HttpApiClient.make(api)` generates a typed client; `HttpApiClient.fromGroup` builds a client for one group without a full API.
- `HttpApiTest` is exported from `effect/http-api` for handler tests.

**[Source]** `ai-docs/src/51_http-server/10_basics.ts`, `effect/http-api` exports.

### HttpClient

- `FetchHttpClient.layer` works in the browser and Node 18+.
- `HttpClient.mapRequest(HttpClientRequest.prependUrl(...))` sets a base URL; on the server render this is how the `domains` example points relative `/api` calls at `http://localhost:3000`.
- In the browser, leave URLs relative and let Vite proxy.

### Config

**[Docs]** `Config` is both a description and an `Effect`:

```ts
import { Config, Effect } from "effect"

const AppConfig = Config.all({
  port: Config.Port("PORT").pipe(Config.withDefault(3000)),
  file: Config.String("CONCERTS_FILE").pipe(Config.withDefault("data/concerts.json"))
})

const program = Effect.gen(function*() {
  const { port, file } = yield* AppConfig
  // ...
})
```

- `Config.withDefault` only applies when the value is absent; invalid input still fails.
- `Config.option`, `Config.orElse`, `Config.Redacted`, `Config.schema` cover optional/fallback/secret/structured config.
- `ConfigProvider.fromEnv`, `fromUnknown`, `fromDotEnv`, `fromDir`; `ConfigProvider.layer(provider)` installs one.
- `Config` can be yielded directly in `Effect.gen`; no provider means env vars.

**[Source]** <https://effect.website/docs/v4/configuration>

### Schema

- `Schema.Class`, `Schema.Struct`, `Schema.TaggedEnum`, `Schema.TaggedError`, `Schema.Array`, `Schema.optional`.
- v4 decode API is **`Schema.decodeEffect(schema)(input)`**, not the v3 `Schema.decodeUnknown`. This is a real trap when copying older docs.
- `Schema.decodeSync` for synchronous code; `Schema.encodeEffect` for the other direction.
- `Schema.Class` instances survive `HttpApi` decoding and can carry methods; `Schema.Struct` yields plain objects.

**[Verified locally]** `Schema.decodeEffect(Schema.Array(Concert))(JSON.parse(text))` compiled and parsed the JSON file.

### Cache

**[Docs]** `Cache` deduplicates overlapping work:

```ts
import { Cache, Duration, Effect } from "effect"

const cache = yield* Cache.make({
  capacity: 100,
  timeToLive: Duration.infinity,
  lookup: (id: string) => loadConcert(id)
})

const concert = yield* Cache.get(cache, "abc")
```

- Concurrent lookups for the same key compute once; other fibers wait.
- Failures are cached; interruption removes the key.
- LRU eviction at capacity; TTL from load time.
- `Cache.refresh`, `size`, `has`, `invalidate`, `invalidateAll`.

For `concert-list`, the UI's Query cache already covers client-side dedupe; a backend `Cache` is unnecessary for a JSON file of tens of rows. Use it only if a lookup becomes expensive or remote. **[Recommendation]**

### Persistence

#### JSON file (recommended v1)

**[Verified locally]** This service compiled and served filtered rows:

```ts
// src/concerts/services/Concerts.ts
import { NodeFileSystem } from "@effect/platform-node"
import { Config, Context, Effect, Layer, Schema } from "effect"
import { FileSystem } from "effect/FileSystem"
import { Concert } from "../../domain/Concert.ts"

export class Concerts extends Context.Service<
  Concerts,
  {
    readonly list: (query: {
      readonly search: string
      readonly genre: string
    }) => Effect.Effect<ReadonlyArray<Concert>>
  }
>()("concerts/Concerts") {
  static readonly layer = Layer.effect(
    Concerts,
    Effect.gen(function*() {
      const fs = yield* FileSystem
      const file = yield* Config.String("CONCERTS_FILE").pipe(
        Config.withDefault("data/concerts.json")
      )
      const load = fs.readFileString(file).pipe(
        Effect.flatMap((text) =>
          Schema.decodeEffect(Schema.Array(Concert))(JSON.parse(text))
        ),
        Effect.catch(() => Effect.succeed([] as ReadonlyArray<Concert>))
      )
      return Concerts.of({
        list: ({ search, genre }) =>
          load.pipe(
            Effect.map((rows) =>
              rows.filter((row) =>
                (genre === "" || row.genre === genre) &&
                row.artist.toLowerCase().includes(search.toLowerCase())
              )
            )
          )
      })
    })
  ).pipe(Layer.provide(NodeFileSystem.layer))
}
```

`data/concerts.json`:

```json
[
  {"id":"1","artist":"Alice","venue":"Hall","city":"Lisbon","date":"2026-12-10","genre":"rock"},
  {"id":"2","artist":"Bob","venue":"Jazz Club","city":"Porto","date":"2026-12-11","genre":"jazz"}
]
```

For writes, use a temp file + `rename` for atomicity, and serialize writes through a `Queue` or `Semaphore` if concurrent requests can mutate. **[Recommendation]**

#### SQLite

**[Docs]** v4 SQL core is `effect/sql`; the driver is `@effect/sql-sqlite-node@4.2.0`:

```ts
import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-node"
import { SqlClient, SqlModel, SqlSchema } from "effect/sql"

const SqlLive = SqliteClient.layer({ filename: "data/concerts.db" })

const MigratorLayer = SqliteMigrator.layer({
  loader: SqliteMigrator.fromRecord({
    "0001_create_concerts": Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      yield* sql`
        CREATE TABLE concerts (
          id TEXT PRIMARY KEY,
          artist TEXT NOT NULL,
          venue TEXT NOT NULL,
          city TEXT NOT NULL,
          date TEXT NOT NULL,
          genre TEXT NOT NULL
        )
      `
    })
  })
})

const DbLive = MigratorLayer.pipe(Layer.provideMerge(SqlLive))
```

- `SqlModel.makeRepository(Model, { tableName, idColumn })` derives insert/update/find/delete.
- `SqlSchema.findAll` decodes rows with the model schema.
- Use `Model.Class` for one field declaration that derives DB/JSON variants.
- **Do not install `@effect/sql` (0.52.1) for v4**; that is the v3 package line. Use `effect/sql` + the 4.2.0 driver. **[Source]** npm registry + `ai-docs/src/40_sql/10_basics.ts`.

SQLite is worth it when you add writes, migrations, or thousands of rows. For a personal read-mostly list, JSON is simpler and inspectable. **[Recommendation]**

### Layer composition

- `Layer.mergeAll(a, b)` runs layers in parallel and combines outputs.
- `Layer.provide(target, dependency)` / `.pipe(Layer.provide(dep))` supplies requirements.
- `Layer.provideMerge(dep)` supplies and keeps the dependency's output.
- `Layer.effect(Service, effect)` builds a service from an Effect.
- `Layer.suspend(() => ...)` defers construction until the layer is built (important for `document`).
- In UI, `Component.provide(layer)` scopes services to a component subtree; memoized per Env, closed on last unmount.
- Server handlers: provide the service layer to the **handler** layer before merging, as shown in §3.2.

### Error handling

```ts
export class ConcertNotFound extends Schema.TaggedError<ConcertNotFound>()(
  "ConcertNotFound",
  { id: Schema.String }
) {}

// endpoint
error: ConcertNotFound.pipe(HttpApiSchema.status(404))

// service
Effect.catchTag("ConcertNotFound", (error) => Effect.succeed(fallback))

// client boundary
client.concerts.get({ params: { id } }).pipe(
  Effect.mapError((error) => new ConcertNotFound({ id }))
)
```

- Expected failures are typed values; defects are `Effect.die`.
- `Effect.catchTag`/`catchTags` handle specific tags; `Effect.mapError` translates transport/schema errors into domain errors.
- `Effect.orDie` is appropriate at a boundary where the error is truly unexpected (the SQL docs use it for DB/encoding failures).
- In UI, a Query's `error` schema drives `AsyncResult` failure; `onChange` can react to a specific `_tag`.
- `HttpApiSchema.status(...)` maps a domain error to an HTTP status.

---

## 8. Known limitations, churn, and whether snapshots are stable enough

### Documented preview caveats

- **Public preview / experimental.** The article calls it experimental; every `effect/ui` module is marked `@stability unstable` / experimental. **[Source]** article, `ai-docs/src/90_ui/index.md`.
- **API may change in minor releases.** The 4.2.0 changelog explicitly says so. Pin exact `4.2.0`. **[Source]** changelog.
- **`exactOptionalPropertyTypes` is required.** Without it, mounting can fail to type-check. **[Source]** README/LLMS.
- **`staleTime` is required on `Query.Service` in 4.2.** Article-era snippets that omit it do not compile. **[Verified locally]**
- **v4 Schema decode API changed.** `Schema.decodeEffect`, not `Schema.decodeUnknown`; `Schema.decodeSync` for sync. Copying v3 examples fails. **[Verified locally]**
- **`Command.make` takes an options object** (`{ args: ... }` or `{}`), not a bare args schema. **[Source]** `src/ui/Command.ts`.
- **`HttpApiClient.make` is an Effect, not a Layer.** Wrap it in `Layer.effect`. **[Verified locally]**
- **Snapshot packages are `0.0.0` with peer `effect ^4.1.4`.** They are per-commit; `main` moves. **[Verified]** tarball.
- **`@effect/ui` and `@effect/ui-kit` are not on npm**; `@effect/ui-devtools`, `@effect/ui-native`, `@effect/ui-opentui` are on npm at 4.2.0. **[Verified]** registry.
- **Docs drift is real.** The launch article (Nov 26) says "Effect UI isn't on npm yet"; `effect@4.2.0` (Dec 2) ships it. Prefer the installed `.d.ts`, `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/90_ui` over the website. **[Recommendation]**

### SSR-specific caveats

- Server runs `init`/`update`/`view`; no Commands, no Subscriptions, no mounts. Only queries fetch. **[Source]** `09_server/10_server-rendering.ts`.
- Services provided to `layerHttp` are captured at server start and shared across requests; use `HtmlServer.renderToHtml` for per-request services.
- Hydration drops clicks/submits before adopt; typed values are kept.
- `vite build --watch` unsupported.
- Don't manually chunk `effect/ui`; lazy pages can pull framework code back into the initial bundle.
- A component library importing `effect/ui` must load `effect` the same way (`ssr.noExternal`).
- `HtmlServerVite`'s `origin` is for prerender requests, not the dev listener.
- Prerendered pages all come from the root `index.html`; a relative `base` breaks nested pages' asset URLs.

### Runtime/behavior caveats

- Queries never retry a failed fetch; the fetcher must retry.
- A fetch in flight when a component unmounts continues and fills the cache.
- Keep-alive children have stale props/`onEmit`; predicates must read `model`/`props`/`queries` from the argument, not the view closure. A long list of known limits is in `LLMS.md`.
- `Component.lazy` pages replace server-rendered nodes with a fallback before loading on the client.
- Kit components are headless; there is no styled design system.
- Performance: Effect UI was 4.12× vanilla JS across the js-framework-benchmark operations, 52.8 kB compressed, 381 ms first paint with 1,000 rows. Fine for a small list; use `VirtualList` for thousands. **[Source]** article.

### Are snapshots stable enough for a small personal app?

**Use `effect@4.2.0`, not snapshots.** 4.2.0 is an npm release with a lockfile and a changelog; snapshots are per-commit and explicitly `0.0.0`. The UI API is still experimental, so even 4.2.0 is not "stable" in the semver sense, but it is the most reproducible option today. For a personal app:

- Pin `effect@4.2.0` exactly and commit `pnpm-lock.yaml`.
- Keep the UI surface small (one page, one query, native controls).
- Avoid exotic features (keep-alive, SSR, stream queries) until they are needed.
- Budget a short upgrade pass when moving to 4.3+; read the changelog and the installed `AGENTS.md`.
- If you must use a snapshot for a specific fix, pin a short SHA and record it in the README. **[Recommendation]**

---

## 9. Recommended layout for `concert-list`

```text
.
├── index.html
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── vite.config.ts
├── data/
│   └── concerts.json
└── src/
    ├── main.ts                     # BrowserHost.mount(App, Router.props(...))
    ├── App.ts                      # root + Router.subscription
    ├── routes.ts                   # Route.union
    ├── styles.css
    ├── domain/
    │   ├── Concert.ts              # Schema.Class + errors
    │   └── ConcertsApi.ts          # shared HttpApi contract
    ├── concerts/
    │   ├── services/
    │   │   ├── Concerts.ts         # JSON/SQLite implementation
    │   │   └── ConcertsClient.ts   # HttpApiClient service
    │   ├── queries/
    │   │   └── ListConcerts.ts     # Query.Service
    │   └── components/
    │       └── ConcertFilters.ts   # filters + events
    ├── pages/
    │   └── ConcertsPage.ts         # view + queries
    └── server/
        ├── ConcertsApiLive.ts
        └── server.ts               # Node entry
```

Why this shape:

- `domain/` is importable by both sides and has no server code.
- `concerts/` is a slice; it owns its service, query and feature components.
- `pages/` imports the slice; the slice never imports a page.
- `server/` imports `domain` + the slice service; the client never imports `server/`.
- `main.ts` provides only platform Layers; domain Layers are provided by components with `Component.provide`.

If you add SSR later, replace `main.ts` with `entry.client.ts` (`HtmlHydrate.hydrate`) and add `entry.server.ts` (`layerHttp`), keeping the same `App.ts`, `routes.ts`, `pages/` and `concerts/`.

---

## 10. Minimal end-to-end skeleton

All code below was compiled against `effect@4.2.0` with `strict` + `exactOptionalPropertyTypes`; the server and typed client were also run on Node 24.22.3.

### `src/domain/Concert.ts`

```ts
import { Schema } from "effect"

export class Concert extends Schema.Class<Concert>("Concert")({
  id: Schema.String,
  artist: Schema.String,
  venue: Schema.String,
  city: Schema.String,
  date: Schema.String,
  genre: Schema.String
}) {}
```

### `src/domain/ConcertsApi.ts`

```ts
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { Concert } from "./Concert.ts"

export class ConcertsApi extends HttpApi.make("concerts").add(
  HttpApiGroup.make("concerts").add(
    HttpApiEndpoint.get("list", "/api/concerts", {
      query: { search: Schema.String, genre: Schema.String },
      success: Schema.Array(Concert)
    })
  )
) {}
```

### `src/concerts/services/Concerts.ts`

Use the JSON-file service from §7. It compiles and ran.

### `src/concerts/services/ConcertsClient.ts`

```ts
import { Context, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ConcertsApi } from "../../domain/ConcertsApi.ts"

export class ConcertsClient extends Context.Service<
  ConcertsClient,
  HttpApiClient.ForApi<typeof ConcertsApi>
>()("concerts/Client") {
  static readonly layer = Layer.effect(
    ConcertsClient,
    HttpApiClient.make(ConcertsApi)
  ).pipe(Layer.provide(FetchHttpClient.layer))
}
```

### `src/concerts/queries/ListConcerts.ts`

```ts
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { Concert } from "../../domain/Concert.ts"
import { ConcertsClient } from "../services/ConcertsClient.ts"

export class ListConcerts extends Query.Service<ListConcerts>()("concerts/ListConcerts", {
  args: { search: Schema.String, genre: Schema.String },
  success: Schema.Array(Concert),
  error: Schema.String,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* ConcertsClient
      return ({ search, genre }) =>
        client.concerts.list({ query: { search, genre } }).pipe(
          Effect.mapError((error) => String(error))
        )
    })
  )
}
```

### `src/pages/ConcertsPage.ts`

```ts
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AsyncResult } from "effect/reactivity"
import { Layer } from "effect"
import { ListConcerts } from "../concerts/queries/ListConcerts.ts"
import { ConcertsClient } from "../concerts/services/ConcertsClient.ts"

export const ConcertsMessage = UiSchema.TaggedEnum({
  UpdatedSearch: { search: Schema.String },
  UpdatedGenre: { genre: Schema.String }
})

export const ConcertsPageNoDeps = Html.component({
  name: "ConcertsPage",
  model: Schema.Struct({ search: Schema.String, genre: Schema.String }),
  message: ConcertsMessage,
  queries: {
    concerts: {
      query: ListConcerts,
      args: ({ model }) => ({ search: model.search, genre: model.genre }),
      debounce: "250 millis"
    }
  }
}).make({
  init: () => ({ search: "", genre: "" }),
  update: {
    UpdatedSearch: ($, { search }) => $.evolve({ search }),
    UpdatedGenre: ($, { genre }) => $.evolve({ genre })
  },
  view: (h, model) =>
    h.main(
      h.h1("Concerts"),
      h.input
        .attr("type", "search")
        .attr("aria-label", "Search concerts")
        .value(model.search)
        .on("input", ({ value }) =>
          ConcertsMessage.UpdatedSearch({ search: value })
        ),
      h.select
        .attr("aria-label", "Genre")
        .value(model.genre)
        .on("change", ({ value }) =>
          ConcertsMessage.UpdatedGenre({ genre: value })
        )
        .children(
          h.option.attr("value", "").children("All genres"),
          h.option.attr("value", "rock").children("Rock"),
          h.option.attr("value", "jazz").children("Jazz")
        ),
      AsyncResult.match(h.queries.concerts, {
        onInitial: ({ waiting }) =>
          h.p(waiting ? "Searching..." : "Loading concerts..."),
        onFailure: () =>
          h.p.attr("role", "alert").children("Could not load concerts."),
        onSuccess: ({ value, waiting }) =>
          h.ul.attr("aria-busy", `${waiting}`).children(
            value.map((concert) =>
              h.li.key(concert.id).children(
                `${concert.artist} — ${concert.venue}, ${concert.city} (${concert.date})`
              )
            )
          )
      })
    )
})

export const ConcertsPage = ConcertsPageNoDeps.pipe(
  Component.provide(
    ListConcerts.layer.pipe(Layer.provide(ConcertsClient.layer))
  )
)
```

### `src/App.ts` + `src/routes.ts`

```ts
// src/routes.ts
import { Route } from "effect/ui"
import { Schema } from "effect"

export const AppRoute = Route.union({
  Concerts: Route.make("/", { search: { q: Schema.optional(Schema.String) } }),
  NotFound: Route.make("/*")
})
export type AppRoute = typeof AppRoute.Type
```

```ts
// src/App.ts
import { Schema } from "effect"
import { Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ConcertsPage } from "./pages/ConcertsPage.ts"
import { AppRoute } from "./routes.ts"

const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute }
})

export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage
}).make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route })
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route })
    )
  ],
  view: (h, model) =>
    AppRoute.match(model.route, {
      Concerts: () => ConcertsPage(h, {}),
      NotFound: () => h.main(h.h1("Not found"))
    })
})
```

### `src/main.ts`

```ts
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"

const Main = Layer.suspend(() =>
  BrowserHost.mount(App, Router.props(AppRoute), document.getElementById("app")!)
).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute }))
)

Layer.launch(Main).pipe(Effect.runFork)
```

### `src/server/ConcertsApiLive.ts` + `src/server.ts`

Use §3.2 exactly (handler layer provided with `Concerts.layer`, then merged with `HttpServer.layerServices`).

### `index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Concerts</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

For the SSR variant, the same shell needs `<div id="app"><!--app-html--></div>` and a client entry script; `HtmlServerVite` fills the marker.

### `vite.config.ts`

Use §1.4's two-process config (`host`, `strictPort`, `/api` proxy).

### Phone check

- Run `pnpm dev`.
- Open `http://<laptop-ip>:5173` on the phone.
- Search and genre filter hit `/api/concerts` through the Vite proxy.
- No CORS, no `localhost` in browser code.

---

## 11. Practical implications for this project

1. **Do not install `@effect/ui` snapshots.** Use `effect@4.2.0` and import from `effect/ui`, `effect/ui/html`, `effect/ui/kit`. This is the biggest correction to the launch article.
2. **Pin exact versions.** `effect@4.2.0`, `vite@^8.4.1`, `vitest@^5.1.2`, `@effect/vitest@4.2.0`, `typescript@^7.0.2`. Commit the lockfile.
3. **Start client-only + separate API + Vite proxy.** No SSR for v1. It is the smallest surface and works on a phone.
4. **Keep the contract in `domain/ConcertsApi.ts`.** Shared `HttpApi` definition is practical and avoids codegen; never import the server live module into the client.
5. **Use relative `/api` URLs in the browser.** `HttpApiClient.make(ConcertsApi)` with no `baseUrl`; let Vite proxy. This is what makes the phone work.
6. **Persist to JSON behind a `Concerts` service.** Swap to SQLite only when writes/migrations/volume justify it.
7. **Use native `<input>`/`<select>` for v1.** Kit `Input`/`Button`/`ToastProvider` are approachable; `Select`/`Switch`/`Slider` are headless and require drawn parts.
8. **Test with Story + one Scene + one Play + one server test.** No browser E2E for a personal app.
9. **Treat the UI as experimental.** Keep the feature surface small, read `node_modules/effect/AGENTS.md` and `ai-docs/src/90_ui`, and expect a short upgrade pass on each minor.
10. **Point coding agents at the installed docs.** `node_modules/effect/AGENTS.md` has a full Effect UI section; `node_modules/effect/ai-docs/src/90_ui` has the worked examples matching the installed version.

---

## 12. Open questions / risks

- **Where will `effect/ui` live long-term?** The article says "we plan to move it into the main Effect monorepo"; the 4.2.0 changelog says it has moved. Current source/npm is authoritative: it is in `effect`. The standalone repo and `@effect/ui` snapshots may lag or lead. Avoid mixing.
- **Will the UI API change in 4.3?** Changelog explicitly says minor releases may break it. No deprecation policy is documented for `effect/ui`.
- **Snapshot support policy.** `@effect/ui` is `0.0.0` with a `^4.1.4` peer; it is unclear whether snapshots will continue to be published now that 4.2 ships the code. If you depend on one, pin a SHA.
- **SSR on a LAN.** Not tested here. `HtmlServerVite.origin` is prerender-only; the dev listener follows Vite's host. If you later adopt SSR, test phone access and `allowedHosts`.
- **SQLite driver maturity in 4.2.** `@effect/sql-sqlite-node@4.2.0` exists and the API is documented, but it is new; JSON is lower-risk for v1.
- **Kit headless component churn.** `Select`, `Switch`, `Slider`, `Dialog` have large unstable prop/part surfaces. Native controls reduce exposure.
- **Performance.** 4.12× vanilla JS is fine for a small list; if the list grows to thousands, add `VirtualList` rather than assuming the DOM will cope.
- **Hydration edge cases** (dropped clicks before adopt, server-shared Layers, keep-alive limits) are documented but easy to hit; another reason to skip SSR initially.
- **`effect@4.2.0` is days old.** Patch releases may fix UI bugs; pin and test upgrades rather than floating.

---

## Sources

All accessed **2026-12-04** unless noted.

### Effect UI

- Launch article: <https://ui.effect.website/article.md> (published 2026-11-26, updated 2026-11-27)
- Effect UI README: <https://github.com/Effect-TS/ui#readme>
- Effect UI full guide: <https://github.com/Effect-TS/ui/blob/main/LLMS.md>
- Effect UI examples: <https://github.com/Effect-TS/ui/tree/main/examples>
- `domains` example: <https://github.com/Effect-TS/ui/tree/main/examples/domains>
  - API: <https://github.com/Effect-TS/ui/blob/main/examples/domains/src/api/DomainsApi.ts>
  - server entry: <https://github.com/Effect-TS/ui/blob/main/examples/domains/src/entry.server.ts>
  - client entry: <https://github.com/Effect-TS/ui/blob/main/examples/domains/src/entry.client.ts>
  - service/client: <https://github.com/Effect-TS/ui/blob/main/examples/domains/src/services/Domains.ts>
- Effect 4.2 UI docs (installed with `effect`):
  - basics: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/01_basics/01_component.ts>
  - entry module: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/01_basics/10_entry-module.ts>
  - queries: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/04_data/10_component-queries.ts>
  - routing: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/08_routing/10_routing.ts>
  - server rendering: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/09_server/10_server-rendering.ts>
  - hydration: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/09_server/20_hydration.ts>
  - project structure: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/02_composition/70_project-structure.ts>
  - testing: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/10_testing/index.md>
  - kit: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/90_ui/11_kit/index.md>
- `effect` 4.2.0 package map: <https://github.com/Effect-TS/effect/blob/main/packages/effect/package.json>
- Effect 4.2.0 changelog (UI moved into `effect`): <https://github.com/Effect-TS/effect/blob/main/packages/effect/CHANGELOG.md>
- UI source:
  - `Query`: <https://github.com/Effect-TS/effect/blob/main/packages/effect/src/ui/Query.ts>
  - `Command`: <https://github.com/Effect-TS/effect/blob/main/packages/effect/src/ui/Command.ts>
  - `Subscription`: <https://github.com/Effect-TS/effect/blob/main/packages/effect/src/ui/Subscription.ts>
  - `HtmlServerVite`: <https://github.com/Effect-TS/effect/blob/main/packages/effect/src/ui/html/HtmlServerVite.ts>
  - kit `Input`: <https://github.com/Effect-TS/effect/blob/main/packages/effect/src/ui/kit/Input.ts>

### Effect v4

- Docs home: <https://effect.website/docs/v4>
- Configuration: <https://effect.website/docs/v4/configuration>
- Cache: <https://effect.website/docs/v4/caching/cache>
- HttpApi walkthrough: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/51_http-server/10_basics.ts>
- HttpApi test example: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/51_http-server/20_testing.ts>
- SQL walkthrough: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/40_sql/10_basics.ts>
- HttpClient walkthrough: <https://github.com/Effect-TS/effect/blob/main/ai-docs/src/50_http-client/10_basics.ts>

### Registry / releases

- `effect@4.2.0`: <https://www.npmjs.com/package/effect/v/4.2.0>
- `@effect/ui` (404): <https://registry.npmjs.org/@effect/ui>
- `@effect/ui-kit` (404): <https://registry.npmjs.org/@effect/ui-kit>
- `@effect/ui-devtools@4.2.0`: <https://www.npmjs.com/package/@effect/ui-devtools/v/4.2.0>
- `@effect/vitest@4.2.0`: <https://www.npmjs.com/package/@effect/vitest/v/4.2.0>
- `@effect/platform-node@4.2.0`: <https://www.npmjs.com/package/@effect/platform-node/v/4.2.0>
- `@effect/sql-sqlite-node@4.2.0`: <https://www.npmjs.com/package/@effect/sql-sqlite-node/v/4.2.0>
- `@effect/sql` (v3 line, 0.52.1): <https://www.npmjs.com/package/@effect/sql>
- pkg.pr.new snapshots: <https://pkg.pr.new/~/Effect-TS/ui>
- `vite@8.4.1`: <https://www.npmjs.com/package/vite/v/8.4.1>
- `vitest@5.1.2`: <https://www.npmjs.com/package/vitest/v/5.1.2>
- `typescript@7.0.2`: <https://www.npmjs.com/package/typescript/v/7.0.2>

### Vite

- Server options (`host`, `allowedHosts`, `port`, `proxy`): <https://vite.dev/config/server-options>
- Preview options (`preview.host`, `preview.proxy`): <https://vite.dev/config/preview-options>

---

### Appendix: exact verification notes

- `pnpm add effect@4.2.0` installed `effect@4.2.0` with `dist/ui`, `dist/ui/html`, `dist/ui/kit`, `dist/ui/testing`; `dist/ui/kit/*.js` count = 55.
- `tsc -p tsconfig.json` with `strict` + `exactOptionalPropertyTypes` passed for:
  - `Concert` schema + `ConcertsApi` + `ListConcerts` + `ConcertsPage` + `App` + `BrowserRouter` mount.
  - Provider + reader + `$.send`.
  - `HttpApi` server + `HttpApiBuilder` + `NodeHttpServer`.
  - JSON-file `Concerts` service + `Schema.decodeEffect`.
- Runtime:
  - `node --experimental-strip-types src/server2.ts` logged `Listening on http://[::]:3000`.
  - `curl 'http://localhost:3000/api/concerts?search=ali&genre='` returned the single matching row.
  - A generated `HttpApiClient` with `baseUrl: "http://localhost:3000"` decoded the response into `Concert` class instances.
- `@effect/ui` snapshot: `https://pkg.pr.new/Effect-TS/ui/@effect/ui@main` returns `200` `application/tar-gzip`; package `version: "0.0.0"`, peer `effect: "^4.1.4"`.

