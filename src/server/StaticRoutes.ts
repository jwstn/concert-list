import { existsSync, statSync } from "node:fs"
import { join, normalize } from "node:path"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { env } from "./config.ts"

const handler = (request: HttpServerRequest.HttpServerRequest) =>
  Effect.gen(function* () {
    const url = new URL(request.url, "http://localhost")
    const pathname = decodeURIComponent(url.pathname)
    if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) {
      return HttpServerResponse.text("Not found", { status: 404 })
    }
    const relative = pathname === "/" ? "index.html" : normalize(pathname).replace(/^[/\\]+/, "")
    const candidate = join("dist", relative)
    const file =
      existsSync(candidate) && statSync(candidate).isFile()
        ? candidate
        : join("dist", "index.html")
    if (!existsSync(file)) {
      return HttpServerResponse.text("Build the client with `pnpm build` first.", { status: 404 })
    }
    return yield* HttpServerResponse.file(file).pipe(Effect.orDie)
  })

export const StaticRoutes = env.serveStatic
  ? HttpRouter.add("GET", "/*", handler)
  : Layer.empty
