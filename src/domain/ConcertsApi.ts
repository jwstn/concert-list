import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { ApiError } from "./Errors.ts"
import { Settings } from "./Settings.ts"
import {
  AuthStatusResponse,
  LibrarySyncResult,
  MatchDecisionView,
  ReviewResponse,
  ShowRefreshResult,
  ShowsResponse,
  StatusResponse,
} from "./Show.ts"

const Query = {
  from: Schema.optional(Schema.String),
  to: Schema.optional(Schema.String),
  months: Schema.optional(Schema.Number),
  maxDistanceKm: Schema.optional(Schema.Number),
  search: Schema.optional(Schema.String),
  includeFestivals: Schema.optional(Schema.Boolean),
  includeCancelled: Schema.optional(Schema.Boolean),
}

export class ConcertsApi extends HttpApi.make("concert-list").add(
  HttpApiGroup.make("concerts")
    .add(
      HttpApiEndpoint.get("getShows", "/shows", {
        query: Query,
        success: ShowsResponse,
        error: ApiError,
      }),
      HttpApiEndpoint.get("getStatus", "/status", {
        success: StatusResponse,
      }),
      HttpApiEndpoint.get("getReview", "/review", {
        success: ReviewResponse,
      }),
      HttpApiEndpoint.get("getSettings", "/settings", {
        success: Settings,
        error: ApiError,
      }),
      HttpApiEndpoint.put("updateSettings", "/settings", {
        payload: Settings,
        success: Settings,
        error: ApiError,
      }),
      HttpApiEndpoint.get("getAuthStatus", "/auth-status", {
        success: AuthStatusResponse,
      }),
      HttpApiEndpoint.post("syncLibrary", "/library/sync", {
        success: LibrarySyncResult,
        error: ApiError,
      }),
      HttpApiEndpoint.post("refreshShows", "/shows/refresh", {
        success: ShowRefreshResult,
        error: ApiError,
      }),
      HttpApiEndpoint.post("approveMatch", "/review/:artistId/approve", {
        params: { artistId: Schema.String },
        payload: Schema.Struct({ attractionId: Schema.String }),
        success: MatchDecisionView,
        error: ApiError,
      }),
      HttpApiEndpoint.post("rejectMatch", "/review/:artistId/reject", {
        params: { artistId: Schema.String },
        payload: Schema.Struct({}),
        success: MatchDecisionView,
        error: ApiError,
      }),
      HttpApiEndpoint.post("skipMatch", "/review/:artistId/skip", {
        params: { artistId: Schema.String },
        payload: Schema.Struct({}),
        success: MatchDecisionView,
        error: ApiError,
      }),
      HttpApiEndpoint.post("manualMatch", "/review/:artistId/manual", {
        params: { artistId: Schema.String },
        payload: Schema.Struct({ attractionId: Schema.String }),
        success: MatchDecisionView,
        error: ApiError,
      }),
      HttpApiEndpoint.post("resetMatch", "/review/:artistId/reset", {
        params: { artistId: Schema.String },
        payload: Schema.Struct({}),
        success: MatchDecisionView,
        error: ApiError,
      }),
      HttpApiEndpoint.post("mergeMatches", "/review/merge", {
        payload: Schema.Struct({
          spotifyArtistIds: Schema.Array(Schema.String),
          attractionId: Schema.String,
        }),
        success: Schema.Array(MatchDecisionView),
        error: ApiError,
      }),
      HttpApiEndpoint.post("resetData", "/data/reset", {
        success: Schema.Struct({ ok: Schema.Boolean }),
        error: ApiError,
      }),
    )
    .prefix("/api"),
) {}
