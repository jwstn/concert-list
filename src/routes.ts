import { Route } from "effect/ui"

export const AppRoute = Route.union({
  List: Route.make("/"),
  Review: Route.make("/review"),
  Settings: Route.make("/settings"),
  NotFound: Route.make("/*"),
})

export type AppRoute = typeof AppRoute.Type
