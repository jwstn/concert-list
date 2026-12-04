import { Context, Effect, Layer } from "effect"
import { Store } from "../db/Store.ts"
import { SpotifyError } from "../errors.ts"
import { SpotifyClient } from "./SpotifyClient.ts"

interface SpotifyUser {
  readonly id: string
}

interface SpotifyImage {
  readonly url: string
}

interface SpotifyArtistRef {
  readonly id: string | null
  readonly name: string
  readonly images?: ReadonlyArray<SpotifyImage>
}

interface SpotifyTrack {
  readonly id: string | null
  readonly type?: string
  readonly is_local?: boolean
  readonly artists?: ReadonlyArray<SpotifyArtistRef>
  readonly album?: { readonly artists?: ReadonlyArray<SpotifyArtistRef> }
}

interface SpotifyPlaylist {
  readonly id: string
  readonly name: string
  readonly owner: { readonly id: string }
  readonly collaborative: boolean
  readonly snapshot_id: string
}

interface Page<T> {
  readonly items: ReadonlyArray<T>
  readonly next: string | null
}

interface PlaylistItem {
  readonly item?: SpotifyTrack | null
  readonly track?: SpotifyTrack | null
}

interface SavedTrack {
  readonly track: SpotifyTrack
}

interface FollowingPage {
  readonly artists: {
    readonly items: ReadonlyArray<SpotifyArtistRef>
    readonly cursors: { readonly after: string | null }
    readonly next: string | null
  }
}

export interface LibrarySyncResult {
  readonly artists: number
  readonly playlistsRead: number
  readonly playlistsSkipped: number
  readonly syncedAt: string
  readonly demoMode: boolean
}

interface ArtistAccumulator {
  readonly id: string
  name: string
  imageUrl: string | null
  readonly sources: Set<string>
}

const PAGE = 50

export class LibrarySync extends Context.Service<
  LibrarySync,
  {
    readonly sync: Effect.Effect<LibrarySyncResult, unknown>
  }
>()("concert-list/LibrarySync") {
  static readonly layer = Layer.effect(
    LibrarySync,
    Effect.gen(function* () {
      const client = yield* SpotifyClient
      const store = yield* Store

      const sync = Effect.gen(function* () {
        const me = yield* client.getJson<SpotifyUser>("/me")
        const state = yield* store.getSyncStateAll.pipe(Effect.orDie)
        const artists = new Map<string, ArtistAccumulator>()
        const unreadable: Array<{
          id: string
          name: string
          ownerName: string | null
          snapshotId: string | null
        }> = []
        const snapshots = new Map<string, string>()

        const addArtist = (artist: SpotifyArtistRef, kind: string, sourceId: string) => {
          if (artist.id === null || artist.id === "") return
          const existing = artists.get(artist.id)
          if (existing === undefined) {
            artists.set(artist.id, {
              id: artist.id,
              name: artist.name,
              imageUrl: artist.images?.[0]?.url ?? null,
              sources: new Set([`${kind}:${sourceId}`]),
            })
          } else {
            existing.sources.add(`${kind}:${sourceId}`)
          }
        }

        const addTrack = (track: SpotifyTrack, kind: string, sourceId: string) => {
          if (track.is_local === true || track.id === null) return
          if (track.type !== undefined && track.type !== "track") return
          const primary = track.artists ?? []
          const fallback = track.album?.artists ?? []
          const list = primary.length > 0 ? primary : fallback
          for (const artist of list) addArtist(artist, kind, sourceId)
        }

        const playlists: SpotifyPlaylist[] = []
        for (let offset = 0; ; offset += PAGE) {
          const page = yield* client.getJson<Page<SpotifyPlaylist>>("/me/playlists", {
            limit: PAGE,
            offset,
          })
          playlists.push(...page.items)
          if (page.next === null || page.items.length < PAGE) break
        }

        let playlistsRead = 0
        let playlistsSkipped = 0

        for (const playlist of playlists) {
          const readable = playlist.owner.id === me.id || playlist.collaborative
          if (!readable) {
            unreadable.push({
              id: playlist.id,
              name: playlist.name,
              ownerName: null,
              snapshotId: playlist.snapshot_id,
            })
            continue
          }

          if (state[`playlist.${playlist.id}.snapshot`] === playlist.snapshot_id) {
            playlistsSkipped += 1
            continue
          }

          const readResult = yield* Effect.gen(function* () {
            for (let offset = 0; ; offset += PAGE) {
              const page = yield* client.getJson<Page<PlaylistItem>>(
                `/playlists/${playlist.id}/items`,
                { limit: PAGE, offset },
              )
              for (const entry of page.items) {
                const track = entry.item ?? entry.track
                if (track != null) addTrack(track, "playlist", playlist.id)
              }
              if (page.next === null || page.items.length < PAGE) break
            }
            return null
          }).pipe(Effect.match({ onSuccess: () => null, onFailure: (error) => error }))

          if (readResult !== null) {
            if (readResult instanceof SpotifyError && readResult.status === 403) {
              unreadable.push({
                id: playlist.id,
                name: playlist.name,
                ownerName: null,
                snapshotId: playlist.snapshot_id,
              })
              continue
            }
            return yield* Effect.fail(readResult)
          }

          playlistsRead += 1
          snapshots.set(`playlist.${playlist.id}.snapshot`, playlist.snapshot_id)
        }

        for (let offset = 0; ; offset += PAGE) {
          const page = yield* client.getJson<Page<SavedTrack>>("/me/tracks", {
            limit: PAGE,
            offset,
          })
          for (const saved of page.items) addTrack(saved.track, "liked", "")
          if (page.next === null || page.items.length < PAGE) break
        }

        let after: string | null = null
        for (;;) {
          const page: FollowingPage = yield* client.getJson<FollowingPage>("/me/following", {
            type: "artist",
            limit: PAGE,
            ...(after === null ? {} : { after }),
          })
          for (const artist of page.artists.items) addArtist(artist, "followed", "")
          after = page.artists.cursors.after
          if (page.artists.next === null || after === null) break
        }

        const artistInputs = [...artists.values()].map((artist) => ({
          id: artist.id,
          name: artist.name,
          imageUrl: artist.imageUrl,
          sources: [...artist.sources].map((value) => {
            const [kind, sourceId = ""] = value.split(":")
            return { kind: kind as "playlist" | "liked" | "followed", sourceId }
          }),
        }))

        yield* store.syncLibrary(artistInputs, unreadable)
        const syncedAt = new Date().toISOString()
        yield* store.setSyncState("library.syncedAt", syncedAt)
        for (const [key, value] of snapshots) {
          yield* store.setSyncState(key, value)
        }

        return {
          artists: artistInputs.length,
          playlistsRead,
          playlistsSkipped,
          syncedAt,
          demoMode: false,
        }
      })

      return LibrarySync.of({ sync })
    }),
  )
}
