import { Schema } from "effect"

export const MatchStatus = Schema.Literals(["auto", "approved", "rejected", "skipped", "unmatched"])
export type MatchStatus = typeof MatchStatus.Type

export const EventStatus = Schema.Literals(["onsale", "offsale", "cancelled", "postponed", "rescheduled", "unknown"])
export type EventStatus = typeof EventStatus.Type

export const ArtistSourceKind = Schema.Literals(["playlist", "liked", "followed"])
export type ArtistSourceKind = typeof ArtistSourceKind.Type

export class ShowArtist extends Schema.Class<ShowArtist>("ShowArtist")({
  spotifyArtistId: Schema.String,
  name: Schema.String,
}) {}

export class ShowVenue extends Schema.Class<ShowVenue>("ShowVenue")({
  name: Schema.String,
  city: Schema.NullOr(Schema.String),
  country: Schema.NullOr(Schema.String),
  latitude: Schema.NullOr(Schema.Number),
  longitude: Schema.NullOr(Schema.Number),
}) {}

export class Show extends Schema.Class<Show>("Show")({
  id: Schema.String,
  title: Schema.String,
  startAt: Schema.String,
  localDate: Schema.String,
  localTime: Schema.NullOr(Schema.String),
  status: EventStatus,
  isFestival: Schema.Boolean,
  venue: ShowVenue,
  distanceKm: Schema.NullOr(Schema.Number),
  artists: Schema.Array(ShowArtist),
  ticketUrl: Schema.NullOr(Schema.String),
  source: Schema.String,
}) {}

export class ShowsMeta extends Schema.Class<ShowsMeta>("ShowsMeta")({
  librarySyncedAt: Schema.NullOr(Schema.String),
  showsSyncedAt: Schema.NullOr(Schema.String),
  pendingReviews: Schema.Number,
  unmatchedArtists: Schema.Number,
  hiddenNoVenue: Schema.Number,
  stale: Schema.Boolean,
  partial: Schema.Boolean,
  radiusKm: Schema.Number,
  cityName: Schema.String,
  sourceNote: Schema.String,
  demoMode: Schema.Boolean,
}) {}

export class ShowsResponse extends Schema.Class<ShowsResponse>("ShowsResponse")({
  shows: Schema.Array(Show),
  meta: ShowsMeta,
}) {}

export class UnreadablePlaylist extends Schema.Class<UnreadablePlaylist>("UnreadablePlaylist")({
  id: Schema.String,
  name: Schema.String,
}) {}

export class StatusResponse extends Schema.Class<StatusResponse>("StatusResponse")({
  librarySyncedAt: Schema.NullOr(Schema.String),
  showsSyncedAt: Schema.NullOr(Schema.String),
  needsReauth: Schema.Boolean,
  pendingReviews: Schema.Number,
  unmatchedArtists: Schema.Number,
  unreadablePlaylists: Schema.Array(UnreadablePlaylist),
  rateLimitAvailable: Schema.NullOr(Schema.Number),
  stale: Schema.Boolean,
  partial: Schema.Boolean,
  radiusKm: Schema.Number,
  cityId: Schema.String,
  cityName: Schema.String,
  demoMode: Schema.Boolean,
  sourceNote: Schema.String,
}) {}

export class MatchCandidate extends Schema.Class<MatchCandidate>("MatchCandidate")({
  attractionId: Schema.String,
  name: Schema.String,
  score: Schema.Number,
  upcomingCount: Schema.Number,
  sampleShows: Schema.Array(Schema.String),
}) {}

export class ReviewItem extends Schema.Class<ReviewItem>("ReviewItem")({
  spotifyArtistId: Schema.String,
  name: Schema.String,
  sources: Schema.Array(Schema.String),
  candidates: Schema.Array(MatchCandidate),
}) {}

export class ReviewResponse extends Schema.Class<ReviewResponse>("ReviewResponse")({
  items: Schema.Array(ReviewItem),
  unmatched: Schema.Array(ReviewItem),
}) {}

export class MatchDecisionView extends Schema.Class<MatchDecisionView>("MatchDecisionView")({
  spotifyArtistId: Schema.String,
  status: MatchStatus,
  attractionId: Schema.NullOr(Schema.String),
  decidedBy: Schema.Literals(["auto", "user"]),
}) {}

export class LibrarySyncResult extends Schema.Class<LibrarySyncResult>("LibrarySyncResult")({
  artists: Schema.Number,
  playlistsRead: Schema.Number,
  playlistsSkipped: Schema.Number,
  syncedAt: Schema.String,
  demoMode: Schema.Boolean,
}) {}

export class ShowRefreshResult extends Schema.Class<ShowRefreshResult>("ShowRefreshResult")({
  events: Schema.Number,
  added: Schema.Number,
  updated: Schema.Number,
  removed: Schema.Number,
  syncedAt: Schema.String,
}) {}

export class AuthStatusResponse extends Schema.Class<AuthStatusResponse>("AuthStatusResponse")({
  authenticated: Schema.Boolean,
  needsReauth: Schema.Boolean,
  expiresAt: Schema.NullOr(Schema.String),
  scope: Schema.NullOr(Schema.String),
  clientConfigured: Schema.Boolean,
}) {}
