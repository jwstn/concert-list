# Spotify Web API for a single-user, LAN-exposed local app

**Research date: 4 December 2026.** All URLs below were fetched on that date. Spotify docs are living pages; the "Sources" section records the access date for each claim.

---

## Headline conclusion

Use **Authorization Code with PKCE**, no client secret, with the redirect URI registered as `http://127.0.0.1:<port>/callback` — plain `http` is allowed **only for loopback IP literals** (`127.0.0.1` or `[::1]`), and `localhost` is explicitly **not** allowed. Do the OAuth dance on the desktop machine, keep the refresh token server-side, and give the phone a *separate* app-level session (cookie or bearer token) — the phone must never be the OAuth redirect target.

The scopes you need are exactly four: `playlist-read-private playlist-read-collaborative user-library-read user-follow-read`.

The big caveat as of 2026: in **development mode** (which a personal app will be in) you can no longer read the *contents* of playlists you merely follow — only playlists you own or collaborate on. You also lose all batch endpoints (`/tracks?ids=`, `/artists?ids=`, …), search is capped at 10 results per page, and audio features / recommendations / related artists are unavailable to any app created after 27 Nov 2024. A concert-list app must therefore work from the track objects embedded in `/me/tracks` and `/playlists/{id}/items`, and dedupe artists client-side.

---

## 1. OAuth: which flow, which redirect URI, token lifecycle

### 1.1 Flow choice

Spotify supports three flows. Its own guidance:

> "In scenarios where storing the client secret is not safe (e.g. desktop, mobile apps or JavaScript web apps running in the browser), you can use the authorization code with PKCE."

and for long-running server apps that *can* store a secret, plain authorization code is "recommended". ([Authorization](https://developer.spotify.com/documentation/web-api/concepts/authorization), accessed 2026-12-04)

A local app is a **public client** in OAuth terms even though it has a server process: any secret shipped with or stored in a user-writable install is extractable. PKCE also avoids putting a secret in the token-exchange path at all, and it is the flow Spotify's own docs demo with a `127.0.0.1` redirect. **PKCE is the right choice here.** (Recommendation, not a Spotify mandate — Spotify still documents and supports the secret-based code flow.)

PKCE mechanics, per the official tutorial (https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow, accessed 2026-12-04):

- code verifier: 43–128 chars from `[A-Za-z0-9-._~]`
- `code_challenge = BASE64URL(SHA256(verifier))`, `code_challenge_method=S256` (required; `plain` is not what the docs describe)
- authorize: `GET https://accounts.spotify.com/authorize` with `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge`, `code_challenge_method=S256`
- exchange: `POST https://accounts.spotify.com/api/token` with `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `code_verifier`, `Content-Type: application/x-www-form-urlencoded`

Example authorize URL (line breaks for readability; it must be one URL):

```
https://accounts.spotify.com/authorize
  ?response_type=code
  &client_id=<CLIENT_ID>
  &redirect_uri=http%3A%2F%2F127.0.0.1%3A8888%2Fcallback
  &scope=playlist-read-private%20playlist-read-collaborative%20user-library-read%20user-follow-read
  &state=<random-32-bytes-base64url>
  &code_challenge_method=S256
  &code_challenge=<BASE64URL_SHA256_VERIFIER>
```

Token exchange:

```bash
curl -X POST https://accounts.spotify.com/api/token \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=authorization_code \
  -d code="$CODE" \
  -d redirect_uri='http://127.0.0.1:8888/callback' \
  -d client_id="$CLIENT_ID" \
  -d code_verifier="$VERIFIER"
```

Response contains `access_token`, `token_type: "Bearer"`, `scope`, `expires_in: 3600`, and a `refresh_token`. No `Authorization: Basic` header is used in the PKCE exchange — the docs list `client_id` as a body parameter instead.

### 1.2 Redirect URI rules (the part that decides your architecture)

From [Redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri) (accessed 2026-12-04):

- "Use HTTPS for your redirect URI, **unless you are using a loopback address**, when HTTP is permitted."
- "If you are using a loopback address, use the explicit IPv4 or IPv6, like `http://127.0.0.1:PORT` or `http://[::1]:PORT`."
- "**`localhost` is not allowed as redirect URI.**"
- Exact match is required ("including upper or lowercase, terminating slashes"), with one exception: loopback IP literals may use a **dynamically assigned port**, so you may register `http://127.0.0.1` with no port and supply the chosen port at authorize time. That exception does not apply to non-loopback hosts.

Enforcement timeline ([blog, 12 Feb 2025](https://developer.spotify.com/blog/2025-02-12-increasing-the-security-requirements-for-integrating-with-spotify), accessed 2026-12-04): new clients from **9 April 2025** enforced automatically; existing clients had to migrate by **November 2025**. The implicit grant was removed at the same time. As of Dec 2026 this is fully in force.

Consequences for a LAN-reachable app:

| Redirect URI | Allowed? | Works from phone? |
|---|---|---|
| `http://127.0.0.1:8888/callback` | Yes (loopback literal) | No — on a phone, `127.0.0.1` is the phone itself |
| `http://localhost:8888/callback` | **No** | No |
| `http://192.168.1.50:8888/callback` | **No** — HTTP only permitted for loopback | No |
| `https://192.168.1.50:8443/callback` | Syntactically HTTPS, so not excluded by the stated rule; **not explicitly documented** | Theoretically, but needs a TLS cert valid for a private IP (self-signed → browser interstitial) |

So: **register the loopback URI, complete auth on the desktop, and expose the *application* (not the OAuth callback) to the phone.** This is the only design that is documented to work.

### 1.3 Tokens, refresh, storage

- Access token: **1 hour** (`expires_in: 3600`). ([Access Token](https://developer.spotify.com/documentation/web-api/concepts/access-token), accessed 2026-12-04)
- Refresh token: **6 months**, fixed from the moment of authorization. Refreshing does **not** extend it. After 6 months you must re-run the authorization flow. ([Refreshing tokens](https://developer.spotify.com/documentation/web-api/tutorials/refreshing-tokens), accessed 2026-12-04)
- Refresh request (PKCE — no secret, no Basic header):

```bash
curl -X POST https://accounts.spotify.com/api/token \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=refresh_token \
  -d refresh_token="$REFRESH_TOKEN" \
  -d client_id="$CLIENT_ID"
```

- The refresh response **may omit `refresh_token`**. If it does, keep using the existing one — do not null it out. This is the single most common refresh bug. The docs state it explicitly in both the PKCE tutorial and the refreshing-tokens page.
- On `invalid_grant`, the refresh token is dead: discard it and send the user through authorization again. Do not retry in a loop.
- Docs do not publish an access-token revocation endpoint or a refresh-token revocation endpoint; "log out" means deleting the stored token locally (and optionally revoking the app's access in the Spotify account UI, which is outside the Web API).

Storage (recommendation): OS keychain (libsecret / Keychain / DPAPI) or a `0600` file in the user's config dir. Never in `localStorage`, never in the repo, never in a log line. If the LAN server is reachable by other devices, the *Spotify* tokens must stay on the server and never be sent to the phone.

---

## 2. Scopes

Exact strings, from [Scopes](https://developer.spotify.com/documentation/web-api/concepts/scopes) (accessed 2026-12-04):

| Need | Scope |
|---|---|
| User's own + followed **private** playlists | `playlist-read-private` |
| **Collaborative** playlists in `/me/playlists` | `playlist-read-collaborative` |
| Playlist items (`/playlists/{id}/items`) | `playlist-read-private` (listed as the endpoint's required scope) |
| Liked Songs (`/me/tracks`) | `user-library-read` |
| Followed artists (`/me/following?type=artist`) | `user-follow-read` |
| `/me` profile (display name, avatar) | `user-read-private` — optional; see caveat below |

Recommended scope string:

```
playlist-read-private playlist-read-collaborative user-library-read user-follow-read
```

Notes and traps:

- `playlist-read-private` is the scope that gates `/playlists/{id}/items`, **even for your own public playlists**. Without it you get 403.
- `playlist-read-collaborative` is needed for collaborative playlists *owned by other users* to appear in `/me/playlists`. The playlists concept page says `/me/playlists` returns "the playlists the user owns and the playlists the user is following, **excluding collaborative playlists owned by other users**" by default, then lists collaborative ones as returned "only when the scope `playlist-read-collaborative` has been granted". The two sentences are in tension; treat the scope as required and verify empirically. ([Playlists concept](https://developer.spotify.com/documentation/web-api/concepts/playlists), accessed 2026-12-04)
- Do **not** request `user-read-email` or `user-library-modify` / `playlist-modify-*` — a read-only app does not need them, and every extra scope is another consent-screen line.
- `user-read-private` is documented as required for `GET /me`, but since Feb 2026 `GET /me` no longer returns `country`, `email`, `product`, `followers`, or `explicit_content` in development mode. If you only need the user id/display name, the scope is still required by the reference but buys very little. ([Feb 2026 changelog](https://developer.spotify.com/documentation/web-api/references/changes/february-2026), accessed 2026-12-04)

---

## 3. Endpoints, page sizes, totals, and full enumeration

All requests need `Authorization: Bearer <access_token>`. Base URL `https://api.spotify.com`.

### 3.1 Summary table

| What | Endpoint | Max `limit` | Default | Paging | `total`? |
|---|---|---|---|---|---|
| Playlists owned/followed | `GET /me/playlists` | **50** | 20 | `offset` (max offset 100,000) | yes |
| Playlist contents | `GET /playlists/{id}/items` | **50** | 20 | `offset` | yes |
| Liked Songs | `GET /me/tracks` | **50** | 20 | `offset` | yes |
| Followed artists | `GET /me/following?type=artist` | **50** | 20 | **cursor** (`after`), not offset | yes, under `artists.total` |

Sources: [Get Current User's Playlists](https://developer.spotify.com/documentation/web-api/reference/get-a-list-of-current-users-playlists), [Get Playlist Items](https://developer.spotify.com/documentation/web-api/reference/get-playlists-items), [Get User's Saved Tracks](https://developer.spotify.com/documentation/web-api/reference/get-users-saved-tracks), [Get Followed Artists](https://developer.spotify.com/documentation/web-api/reference/get-followed) — all accessed 2026-12-04.

### 3.2 Example requests

```http
GET /v1/me/playlists?limit=50&offset=0
Authorization: Bearer <token>
```

```http
GET /v1/playlists/3cEYpjA9oz9GiPac4AsH4n/items?limit=50&offset=0
Authorization: Bearer <token>
```

```http
GET /v1/me/tracks?limit=50&offset=0
Authorization: Bearer <token>
```

```http
GET /v1/me/following?type=artist&limit=50&after=0I2XqVXqHScXjHhk6AYYRe
Authorization: Bearer <token>
```

### 3.3 Enumerating everything efficiently

- **Follow `next` until `null`.** Every paging object has `next`/`previous`/`offset`/`limit`/`total`. Using `next` avoids off-by-one bugs and survives changes to default limits. For `/me/following`, the cursor is `artists.cursors.after`; stop when `artists.next` is `null`.
- **`limit=50` on every call.** 50 is the hard max on all four endpoints; there is no `limit=100`.
- **Trim payloads with `fields`.** `/me/playlists` and `/playlists/{id}/items` accept a `fields` filter, e.g.

  ```
  fields=total,next,items(item(id,name,type,is_local,artists(id,name)),is_local)
  ```

  This can cut response size by an order of magnitude on large playlists. Caveat: the docs' `fields` examples still reference the old `track` key, while the payload now uses `item`; verify your filter against a real response before relying on it.
- **Use `snapshot_id` to skip unchanged playlists.** Every playlist has a `snapshot_id`; store it alongside your extracted artists and only re-fetch `/playlists/{id}/items` when it changes. The rate-limits page explicitly recommends this, and notes "downloading a playlist can be expensive". ([Rate limits](https://developer.spotify.com/documentation/web-api/concepts/rate-limits), accessed 2026-12-04)
- **Do not call `GET /tracks/{id}` per track.** In development mode the batch endpoint `GET /tracks?ids=` was removed in Feb 2026, so the only efficient source of track metadata is the embedded object inside `/me/tracks` and `/playlists/{id}/items`. Cache those.
- **Same for artists:** `GET /artists?ids=` is gone. If you need artist images/genres, it is one `GET /artists/{id}` per artist. Dedupe first (a 500-artist library is 500 calls). Genres are deprecated anyway.
- **Concurrency:** modest parallelism (2–4 in flight) plus `Retry-After` handling is safer than a 20-way fan-out. The docs publish no numeric rate limit — see §5.
- **Conditional requests:** responses carry `ETag` / `Cache-Control`; send `If-None-Match` and accept `304` where you already have a copy. ([API calls](https://developer.spotify.com/documentation/web-api/concepts/api-calls), accessed 2026-12-04)

### 3.4 The playlist-contents restriction (important)

`GET /playlists/{id}/items` carries an explicit note:

> "This endpoint is only accessible for playlists owned by the current user or playlists the user is a collaborator of. A `403 Forbidden` status code will be returned if the user is neither the owner nor a collaborator."

`GET /playlists/{id}` says the `items` field "is only available for playlists owned by the current user or playlists the user is a collaborator of."

The Feb 2026 migration guide repeats it and adds that for other playlists "only metadata is returned and the `items` field will be absent from the response."

**Implication:** for a playlist you merely *follow*, you can see that it exists (from `/me/playlists`) but you cannot read its tracks. Design around this: derive artists from owned/collaborative playlists, Liked Songs, and followed artists. Do not promise "all followed playlists" coverage. (Sources: [Get Playlist Items](https://developer.spotify.com/documentation/web-api/reference/get-playlists-items), [Get Playlist](https://developer.spotify.com/documentation/web-api/reference/get-playlist), [Feb 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide), accessed 2026-12-04.)

Whether `/me/playlists` still returns `items.total` for non-owned followed playlists is **not clearly documented** — the migration guide implies the whole `items` object is absent. Verify empirically; do not use it for progress bars.

---

## 4. Artist data on each object

### What is present

- **Track object** (`/me/tracks` → `items[].track`, `/playlists/{id}/items` → `items[].item`): `artists: SimplifiedArtistObject[]`, documented as "The artists who performed the track", each with `id`, `name`, `uri`, `href`, `external_urls`, `type`. Also `album.artists` with the same shape ("The artists of the album").
- **Saved track wrapper** (`/me/tracks`): `{ added_at, track }` — note it is still `track`, **not** `item` (unlike playlist items).
- **Playlist item wrapper** (`/playlists/{id}/items`): `{ added_at, added_by, is_local, item, track? }` where `item` is the current field and `track` is deprecated but still present.
- **Followed artist object** (`/me/following`): full `ArtistObject` with `id`, `name`, `images`, `uri`. `followers`, `popularity`, and `genres` are **deprecated/removed** in development mode.
- **`GET /artists/{id}`** is still available in dev mode, returning the same reduced artist object.

### Reliability caveats

- The array is the **performer** list, not a full credit list: no producer, songwriter, remixer, or featured-vs-primary role is exposed. There is no `is_featured` flag. If your concert matching is artist-based, dedupe by `id` and accept that producers/DJs credited only in metadata will be missed.
- No guarantee that `album.artists` equals `track.artists`. Compilations, "Various Artists" albums, and single/album version mismatches routinely differ. Use **track artists**, fall back to album artists only if the track array is empty.
- **Local files** are a real edge case: `is_local: true`, and the track `id`, `album.id`, and every artist `id`/`uri` are `null` (the docs' own example shows `"id": null` for the artist). You cannot match these to Spotify artists — filter `is_local` or null-ID entries before building your artist set.
- Track count: a playlist's `total` counts items, and an item may be `null` if the track is no longer available ("a track object may be `null`"). Handle nulls.
- Podcast episodes can appear in playlists (`additional_types`), so check `type === "track"` before reading `artists`.

Sources: the reference pages cited in §3, plus [Playlists concept / local files](https://developer.spotify.com/documentation/web-api/concepts/playlists), accessed 2026-12-04.

---

## 5. Development-mode restrictions as of December 2026

This is the section most likely to invalidate a design written against 2023-era tutorials.

### 5.1 The February 2026 reset

Announcement: [Update on Developer Access and Platform Security, 6 Feb 2026](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security) (accessed 2026-12-04).

Effective **11 Feb 2026** for new client IDs, **9 Mar 2026** for existing ones:

- App owner must have an active **Spotify Premium** subscription; if it lapses, the app stops working until it is renewed.
- **5 authenticated users** per app, managed via the allowlist in the dashboard.
- Endpoint access reduced to a smaller supported set (see 5.2).
- Client IDs per developer: originally **1**, raised to **25** in [July 2026](https://developer.spotify.com/documentation/web-api/references/changes/july-2026).
- Existing apps were grandfathered on the client-ID/user counts. The March 9 blog update says endpoint-access changes for **existing** integrations were **postponed** — so an older dev-mode app may still have the full endpoint set. A newly created app (which is what a fresh project gets) does not.

The docs' [Quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes) page (accessed 2026-12-04) confirms: "Up to 5 authenticated Spotify users can use an app that is in development mode… Each Spotify user who installs your app will need to be added to your app's allowlist." Non-allowlisted users can authenticate but every API call returns **403**.

For a single-user app this is fine — but **explicitly add your own Spotify account to the allowlist**. The docs do not state that the owner is automatically exempt, and the 403-on-unlisted behaviour is documented.

### 5.2 Endpoints you do *not* have in a new dev-mode app

From the [Feb 2026 changelog](https://developer.spotify.com/documentation/web-api/references/changes/february-2026) (accessed 2026-12-04) — all `[REMOVED]` for development mode:

- `GET /tracks?ids=`, `/albums?ids=`, `/artists?ids=`, `/episodes?ids=`, `/shows?ids=`, `/audiobooks?ids=`, `/chapters?ids=` — **all batch fetch**
- `GET /artists/{id}/top-tracks`, `GET /artists/{id}/related-artists`
- `GET /browse/new-releases`, `/browse/categories`, `/browse/categories/{id}`
- `GET /users/{id}`, `GET /users/{id}/playlists`, `POST /users/{id}/playlists`, `GET /markets`
- `GET /playlists/{id}/tracks` (renamed to `/items`), `POST /playlists/{id}/tracks`, etc.
- All content-specific save/remove/contains/follow endpoints, replaced by `PUT|DELETE /me/library` and `GET /me/library/contains`
- Plus the November 2024 set (below): audio features, audio analysis, recommendations, related artists, featured playlists, category playlists, 30-second previews in multi-get, algorithmic/editorial playlists.

**Still available and relevant to this app:** `GET /me/playlists`, `GET /playlists/{id}`, `GET /playlists/{id}/items`, `GET /me/tracks`, `GET /me/following`, `GET /me`, `GET /me/top/{type}`, `GET /me/player/recently-played`, `GET /artists/{id}`, `GET /artists/{id}/albums`, `GET /albums/{id}`, `GET /albums/{id}/tracks`, `GET /tracks/{id}`, `GET /search`.

### 5.3 Extended quota is not available to you

From [Quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes) (accessed 2026-12-04):

> "as of May 15th 2025, Spotify only accepts applications from organizations (not individuals)."

Requirements: established business entity, active launched service, **≥250k MAU**, presence in key markets, commercial viability, adherence to terms. Review can take up to six weeks.

Backing blog: [Updating the Criteria for Web API Extended Access, 15 Apr 2025](https://developer.spotify.com/blog/2025-04-15-updating-the-criteria-for-web-api-extended-access) (accessed 2026-12-04).

So for an individual's local app: **development mode is the permanent home**. Design for 5 users, Premium required, and the reduced endpoint set. Do not plan a quota-extension escape hatch.

### 5.4 Rate limits and quota

- Rate limit is computed over a **rolling 30-second window**, per app; the numeric ceiling is **not published** and differs between development and extended mode. The docs show only a conceptual chart. ([Rate limits](https://developer.spotify.com/documentation/web-api/concepts/rate-limits), accessed 2026-12-04)
- Development mode also has a separate **quota** system: endpoints are grouped into buckets sharing a limit, counted **per developer account** (since July 2026, not per client ID). Exceeding it returns `429` with `{"error":{"status":429,"message":"Too many requests","reason":"QUOTA_EXCEEDED"}}`.
- Rate-limit 429s normally carry `Retry-After` (seconds). Quota 429s carry the `QUOTA_EXCEEDED` reason. Handle both: honour `Retry-After`, exponential backoff otherwise, and surface "try later" rather than hammering.

Any specific number you see quoted for dev-mode requests/minute (e.g. "180 per minute") is **community folklore, not documented** — treat it as unverified and measure your own 429 rate instead.

---

## 6. Changes 2024–2026 that break naive implementations

| Date | Change | Impact |
|---|---|---|
| **27 Nov 2024** | New apps and existing dev-mode apps lost: Related Artists, Recommendations, Audio Features, Audio Analysis, Featured Playlists, Category Playlists, 30-second preview URLs in multi-get, algorithmic/editorial playlists. ([blog](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api)) | No `valence`/`energy`/`tempo`, no "similar artists" graph, no `preview_url` for new apps. Anything built on audio-feature clustering is dead. |
| **9 Apr 2025** | Implicit grant removed; HTTP redirects restricted to loopback literals; `localhost` banned. ([blog](https://developer.spotify.com/blog/2025-02-12-increasing-the-security-requirements-for-integrating-with-spotify)) | `response_type=token` no longer works; a `localhost` redirect registered from an old tutorial fails validation. |
| **15 May 2025** | Extended quota restricted to organizations (≥250k MAU). ([blog](https://developer.spotify.com/blog/2025-04-15-updating-the-criteria-for-web-api-extended-access)) | Individuals cannot escape dev mode. |
| **11 Feb / 9 Mar 2026** | Development mode shrunk: Premium required, 5 users, reduced endpoints, batch endpoints removed, search `limit` max 50→**10** (default 20→5), playlist `/tracks`→`/items`, `tracks`→`items` field rename, `tracks.tracks.track`→`items.items.item`. ([changelog](https://developer.spotify.com/documentation/web-api/references/changes/february-2026), [migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)) | Biggest breaking change in years. See below. |
| **Mar 2026** | `external_ids` removal on Track/Album **reverted** — still available. ([changelog](https://developer.spotify.com/documentation/web-api/references/changes/march-2026)) | ISRC lookups still possible. |
| **Jul 2026** | Client IDs per developer 1→25; dev-mode quota counted per developer account; quota 429 body gains `reason: QUOTA_EXCEEDED`. ([changelog](https://developer.spotify.com/documentation/web-api/references/changes/july-2026)) | Multiple personal apps share one quota pool. |

### 6.1 Field removals (dev mode) to code defensively against

- **Track:** `available_markets`, `linked_from`, `popularity` removed. (`external_ids` was removed then reverted — keep using `isrc`, but guard for absence.)
- **Album:** `album_group`, `available_markets`, `label`, `popularity` removed.
- **Artist:** `followers`, `popularity` removed.
- **User (`GET /me`):** `country`, `email`, `explicit_content`, `followers`, `product` removed. This is annoying: you can no longer detect Premium via `product`, and cannot get the user's market from `/me`. Use the access token's implicit market instead (omit `market`, let the user's country apply).
- **Playlist:** `tracks` → `items`; nested `tracks.tracks.track` → `items.items.item`. `tracks` still appears as "Deprecated" in responses, so a naive `playlist.tracks.items[0].track` may still work *for now* — do not rely on it.

### 6.2 Market / relinking

- If you pass a user access token and omit `market`, the user's account country is used. If **neither** `market` nor a user token country is available, "the content is considered unavailable for the client" — another reason to always use a user token. ([Get Playlist Items](https://developer.spotify.com/documentation/web-api/reference/get-playlists-items))
- `linked_from` is removed for dev-mode apps, so you can no longer recover the "original" track ID when Spotify relinks a track to a different market edition. `is_playable` and `restrictions.reason` remain. For a read-only concert app this matters little; it would matter if you later tried to write playlists.
- `market` accepts `from_token` on supported endpoints; with a user token it is equivalent to the user's country. ([Track Relinking](https://developer.spotify.com/documentation/web-api/concepts/track-relinking))

---

## 7. Desktop callback + phone on the LAN

The constraints, restated precisely:

1. The OAuth redirect lands in **whatever browser opened the authorize URL**, on whatever machine that browser runs on.
2. `http://127.0.0.1:PORT` is only reachable from the machine it names. A phone opening that URL hits the phone's own loopback, not the desktop's.
3. A LAN IP over plain `http` is not a permitted redirect URI (HTTP is loopback-only), and `localhost` is banned outright.
4. An `https://<LAN-IP>` redirect is not explicitly forbidden, but it requires a certificate the phone trusts for a private IP. Self-signed certs produce a browser interstitial on the redirect, which is a poor (and fragile) UX.

**Therefore: authenticate on the desktop, serve the app to the phone under your own session.** Concretely:

- Desktop: `GET /login` → PKCE authorize → Spotify → `http://127.0.0.1:8888/callback?code=…&state=…` → server exchanges code, stores refresh token, sets an **app session cookie**.
- Phone: opens `http://192.168.1.50:8888/`, presents the app session cookie, server uses the stored Spotify token on its behalf.
- The Spotify access/refresh tokens never leave the desktop process. The phone only ever holds your app's session credential.

Additional practical notes:

- **Bind the HTTP server to the LAN interface deliberately** (`0.0.0.0` or the specific IP), and make the app session token long, random, and `HttpOnly`. Over plain HTTP you cannot use `Secure`; if you care about LAN sniffing, put the app behind HTTPS with a locally-trusted cert (mkcert) or restrict to a trusted network.
- **CSRF on your own login route:** generate `state`, store it server-side (or in a signed, short-lived cookie), and reject mismatches. The PKCE verifier must be stored server-side too — not in a cookie the phone could replay.
- **Callback port:** either fix the port (e.g. 8888) and register `http://127.0.0.1:8888/callback`, or register `http://127.0.0.1` with no port and pass the ephemeral port at authorize time. The latter is documented and legal only for loopback literals.
- **Phone-initiated re-auth:** when the 6-month refresh token expires, the phone cannot complete OAuth. Show "re-authorize on the desktop" and poll/refresh; do not try to proxy the callback.
- **Sleep/network changes:** a laptop that changes LAN IP breaks bookmarks but not auth — the Spotify redirect is always loopback. Optionally mDNS (`hostname.local`) for the phone.
- **Firewall:** opening a port on the LAN is a real exposure. Bind to the LAN only when needed, and treat the session cookie as the only auth boundary.

---

## 8. Recommended setup (judgement, not Spotify policy)

**Auth**
- PKCE, public client, no secret.
- Redirect: `http://127.0.0.1:8888/callback` (fixed port), or register `http://127.0.0.1` and use an ephemeral port.
- `state` + verifier server-side, single-use, 10-minute TTL.
- Store `{refresh_token, obtained_at, scope}` in the OS keychain. Access token in memory only.
- Refresh proactively at ~50 minutes, or reactively on the first 401; single-flight the refresh so concurrent requests don't race.
- Persist a rotated refresh token **only if present** in the response.
- Re-auth prompt at 5.5 months, before the hard 6-month expiry.

**Scopes**
```
playlist-read-private playlist-read-collaborative user-library-read user-follow-read
```

**Sync pipeline**
1. `GET /me/playlists?limit=50` → follow `next`. Keep `id`, `snapshot_id`, `owner.id`, `collaborative`, `items.total` (if present).
2. For each playlist where `owner.id === me` **or** `collaborative === true`: if `snapshot_id` changed, page `GET /playlists/{id}/items?limit=50&fields=…`, extract `item.artists[].id/name`, skip `is_local` and null IDs.
3. `GET /me/tracks?limit=50` → follow `next`, extract `track.artists[]`. (This is Liked Songs; there is no separate endpoint.)
4. `GET /me/following?type=artist&limit=50` → follow `artists.cursors.after` until `next === null`, take `id`/`name`/`images`.
5. Dedupe artists by `id` in a local table; keep `name` as a display fallback and for fuzzy matching against concert listings.
6. Optionally `GET /me/top/artists` (available in dev mode) to rank by affinity.
7. Cache artist IDs forever; refresh playlists only on `snapshot_id` change, Liked Songs on a schedule.

**Failure handling**
- 401 → refresh once → retry once → otherwise re-auth.
- 403 → check dev-mode allowlist and playlist ownership/collaborator status; do not retry.
- 429 → `Retry-After` if present, else exponential backoff with jitter; surface a degraded state.
- `invalid_grant` on refresh → clear tokens, require desktop re-auth.
- Null/missing fields everywhere: `items` may be absent, `item` may be null, `artists` may be `[]`, IDs may be `null`.

---

## 9. Open questions / risks

1. **Followed-playlist contents.** The docs are unambiguous that `/playlists/{id}/items` 403s for playlists you neither own nor collaborate on. If the product goal requires artists from followed playlists, that goal is not achievable in dev mode. Needs a product decision (e.g. ask the user to "make a copy" of playlists they want included — a copy they own *is* readable).
2. **Whether `/me/playlists` still exposes `items.total` for followed playlists.** Not clearly documented post-Feb-2026. Verify with a real account before building UI around it.
3. **Numeric rate limits and quota bucket sizes are unpublished.** Any figure you find online is unverified. Instrument 429s.
4. **Owner allowlist exemption.** The docs do not state the app owner is auto-allowlisted; add your own account explicitly to avoid a confusing 403.
5. **`fields` filter syntax vs. the `track`→`item` rename.** Docs examples lag the payload. Verify filters empirically.
6. **HTTPS redirect to a LAN IP.** Not explicitly prohibited, but undocumented and certificate-hostile. Treat as unsupported.
7. **Post-July-2026 changes.** The changelog index surfaced months only through July 2026 on the pages reachable during this research; later 2026 changes may exist but were not found at `/references/changes/{august,september,october,november}-2026` (all 404). Re-check the changelog before shipping.
8. **Track/artist metadata completeness.** Spotify's artist arrays are performer credits, not full liner notes. Expect missed producers, remixers, and some featured artists. No API-side fix exists now that `related-artists` and `recommendations` are gone.
9. **6-month refresh expiry is a hard cliff.** Without a re-auth UX the app silently dies twice a year.

---

## Sources

All accessed **2026-12-04**.

**Official documentation**
- Authorization — https://developer.spotify.com/documentation/web-api/concepts/authorization
- Redirect URIs — https://developer.spotify.com/documentation/web-api/concepts/redirect_uri
- Scopes — https://developer.spotify.com/documentation/web-api/concepts/scopes
- Quota modes — https://developer.spotify.com/documentation/web-api/concepts/quota-modes
- Rate limits — https://developer.spotify.com/documentation/web-api/concepts/rate-limits
- Access Token — https://developer.spotify.com/documentation/web-api/concepts/access-token
- API calls (pagination, ETag, errors) — https://developer.spotify.com/documentation/web-api/concepts/api-calls
- Apps — https://developer.spotify.com/documentation/web-api/concepts/apps
- Playlists — https://developer.spotify.com/documentation/web-api/concepts/playlists
- Track Relinking — https://developer.spotify.com/documentation/web-api/concepts/track-relinking
- Authorization Code with PKCE — https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
- Refreshing tokens — https://developer.spotify.com/documentation/web-api/tutorials/refreshing-tokens
- Migrate away from Insecure Redirect URIs — https://developer.spotify.com/documentation/web-api/tutorials/migration-insecure-redirect-uri
- February 2026 Dev Mode Changes migration guide — https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide

**Endpoint reference**
- Get Current User's Playlists — https://developer.spotify.com/documentation/web-api/reference/get-a-list-of-current-users-playlists
- Get Playlist — https://developer.spotify.com/documentation/web-api/reference/get-playlist
- Get Playlist Items — https://developer.spotify.com/documentation/web-api/reference/get-playlists-items
- Get Playlist Items [DEPRECATED] — https://developer.spotify.com/documentation/web-api/reference/get-playlists-tracks
- Get User's Saved Tracks — https://developer.spotify.com/documentation/web-api/reference/get-users-saved-tracks
- Get Followed Artists — https://developer.spotify.com/documentation/web-api/reference/get-followed
- Get Track's Audio Features (deprecated) — https://developer.spotify.com/documentation/web-api/reference/get-audio-features

**Changelogs**
- February 2026 — https://developer.spotify.com/documentation/web-api/references/changes/february-2026
- March 2026 (reverts) — https://developer.spotify.com/documentation/web-api/references/changes/march-2026
- July 2026 (client IDs, per-account quota) — https://developer.spotify.com/documentation/web-api/references/changes/july-2026

**Spotify blog announcements**
- 27 Nov 2024 — "Introducing some changes to our Web API" — https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api
- 12 Feb 2025 — "Increasing the security requirements for integrating with Spotify" — https://developer.spotify.com/blog/2025-02-12-increasing-the-security-requirements-for-integrating-with-spotify
- 15 Apr 2025 — "Updating the Criteria for Web API Extended Access" — https://developer.spotify.com/blog/2025-04-15-updating-the-criteria-for-web-api-extended-access
- 6 Feb 2026 — "Update on Developer Access and Platform Security" — https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security

**Explicitly unverified (do not treat as fact)**
- Any specific numeric rate limit or quota bucket size. Not published.
- Whether `https://<private-LAN-IP>` redirect URIs are accepted at registration. Not documented either way.
- Whether the app owner is automatically exempt from the dev-mode allowlist. Not documented.
- Whether `/me/playlists` returns `items.total` for non-owned followed playlists post-Feb-2026. Not documented; contradicts the migration guide's "items field will be absent".
- Whether Spotify artist arrays include every billed collaborator. Docs say "the artists who performed the track"; completeness is not guaranteed.
