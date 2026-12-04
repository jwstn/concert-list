import { spotifyArtistUrl } from "../domain/spotify.ts"
import type { Show, StatusResponse } from "../domain/Show.ts"

type H = any

export const formatDay = (localDate: string): string => {
  const date = new Date(`${localDate}T12:00:00Z`)
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date)
}

export const relativeTime = (iso: string | null): string => {
  if (iso === null) return "never"
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) return "never"
  const minutes = Math.max(0, Math.floor((Date.now() - parsed) / 60_000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

const STATUS_LABELS: Partial<Record<Show["status"], string>> = {
  cancelled: "Cancelled",
  postponed: "Postponed",
  rescheduled: "Rescheduled",
  offsale: "Off sale",
}

export const StatusBadge = (h: H, status: Show["status"]) => {
  const label = STATUS_LABELS[status]
  return label === undefined ? null : h.span.class(`badge badge-${status}`).children(label)
}

const artistNode = (h: H, artist: Show["artists"][number]) => {
  const url = spotifyArtistUrl(artist.spotifyArtistId)
  return url === null
    ? artist.name
    : h.a
        .class("artist-link")
        .attr("href", url)
        .attr("target", "_blank")
        .attr("rel", "noopener noreferrer")
        .children(artist.name)
}

const artistLine = (h: H, artists: Show["artists"]) =>
  artists.flatMap((artist, index) => [index === 0 ? "" : ", ", artistNode(h, artist)])

export const ShowRow = (h: H, show: Show) => {
  const artistContent =
    show.artists.length === 0
      ? show.title
      : show.isFestival
        ? show.title
        : artistLine(h, show.artists)

  return h.li.class("show").key(show.id).children(
    h.div.class("show-line").children(
      h.span.class("show-time").children(show.localTime ?? "TBA"),
      h.span.class("show-artist").children(...(Array.isArray(artistContent) ? artistContent : [artistContent])),
      StatusBadge(h, show.status),
    ),
    h.div.class("show-meta").children(
      h.span.class("show-venue").children(show.venue.name),
      show.venue.city !== null && h.span.class("show-city").children(` · ${show.venue.city}`),
      show.distanceKm !== null &&
        h.span.class("show-distance").children(` · ${show.distanceKm} km straight-line`),
      show.ticketUrl !== null &&
        h.a
          .class("show-ticket")
          .attr("href", show.ticketUrl)
          .attr("target", "_blank")
          .attr("rel", "noopener noreferrer")
          .children(show.source === "ticketmaster" ? "Tickets" : "Demo tickets"),
    ),
    show.isFestival &&
      show.artists.length > 0 &&
      h.div.class("show-lineup").children("Featuring ", ...artistLine(h, show.artists)),
  )
}

export const groupByDay = (shows: ReadonlyArray<Show>) => {
  const groups = new Map<string, Show[]>()
  for (const show of shows) {
    const list = groups.get(show.localDate) ?? []
    list.push(show)
    groups.set(show.localDate, list)
  }
  return [...groups.entries()].map(([date, items]) => ({ date, items }))
}

export const Timestamps = (h: H, status: StatusResponse) =>
  h.p.class("timestamps").children(
    `Library synced ${relativeTime(status.librarySyncedAt)} · Shows updated ${relativeTime(status.showsSyncedAt)}`,
  )

export const Banners = (h: H, status: StatusResponse, renderReviewLink: (label: string) => any) => {
  const banners: any[] = []
  if (status.needsReauth) {
    banners.push(
      h.div.class("banner banner-warn").attr("role", "status").children(
        "Spotify login expired. ",
        h.a.attr("href", "/auth/login").children("Re-authorize on the desktop"),
        ".",
      ),
    )
  }
  if (status.stale) {
    banners.push(
      h.div.class("banner banner-warn").attr("role", "status").children(
        "Showing cached shows. Data is more than 24 hours old",
        status.lastError === null ? "." : `: ${status.lastError}`,
        " Press Refresh.",
      ),
    )
  }
  if (status.partial) {
    banners.push(
      h.div.class("banner banner-warn").attr("role", "status").children(
        "Some data could not be refreshed. Showing the last good snapshot.",
      ),
    )
  }
  if (status.pendingReviews > 0) {
    banners.push(
      h.div.class("banner").attr("role", "status").children(
        `${status.pendingReviews} artist${status.pendingReviews === 1 ? "" : "s"} need review. `,
        renderReviewLink("Review now"),
      ),
    )
  }
  return banners
}
