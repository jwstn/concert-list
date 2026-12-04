# Runbook

Personal concert list for artists in your Spotify library, within a radius of a home city. Default: Cologne, 100 km, next 12 months.

## 1. Prerequisites

- Node.js 24+ (the app uses `node:sqlite` and native TypeScript stripping for production).
- `pnpm` 11+.
- A Spotify account.
- A Ticketmaster Discovery API key (free). Without one the app runs in demo mode with fixture shows.
  **Note:** Ticketmaster's developer registration form currently requires a company name, company website, and a company email address; requests from personal email addresses are rejected. The FAQ still describes the Discovery API as public, but the signup is company-gated. If you cannot register, use demo mode or add a JamBase source (see below).

## 2. Spotify app

1. Open <https://developer.spotify.com/dashboard> and create an app.
2. Add the redirect URI **exactly**:
   `http://127.0.0.1:3000/auth/callback`
   `localhost` is rejected by Spotify; use the IP literal.
3. Copy the Client ID. The Client Secret is not required (PKCE), though the env file may contain one.
4. In development mode, add your Spotify account to the app's user allowlist. A personal app stays in development mode; that is expected.

## 3. Environment

```sh
cp .env.example .env
```

| Variable | Required | Meaning |
|---|---|---|
| `SPOTIFY_CLIENT_ID` | yes | Spotify app client id |
| `SPOTIFY_REDIRECT_URI` | yes | `http://127.0.0.1:3000/auth/callback` |
| `TICKETMASTER_API_KEY` | for live shows | Free Discovery API consumer key |
| `APP_ORIGIN` | dev | `http://127.0.0.1:5173`; set to `http://<laptop-ip>:3000` for production LAN use |
| `PORT` | no | API port, default `3000` |
| `DATABASE_PATH` | no | default `data/concert-list.sqlite` |
| `AUTH_PATH` | no | default `data/auth.json` |
| `DEMO_MODE` | no | Demo is the default when `TICKETMASTER_API_KEY` is empty. `0` disables it; `1` forces it |
| `SERVE_STATIC` | prod | `1` serves the built `dist/` from the API process |

## 4. Run

```sh
pnpm install
pnpm dev
```

- App: <http://127.0.0.1:5173>
- API: <http://127.0.0.1:3000>
- Phone: `http://<laptop-ip>:5173` while both are on the same Wi-Fi.

Open the app on the **desktop** and click `Re-authorize` once. The OAuth callback lands on `127.0.0.1:3000`; the server stores the refresh token and the phone uses that session without logging in.

Sync the library from Settings, then refresh the list. If no Ticketmaster key is configured, the app uses demo data and says so in the footer.

### Demo mode without Spotify

Demo mode is automatic when `TICKETMASTER_API_KEY` is empty, so `pnpm dev` is enough. To force it with a key present, or to isolate the database:

```sh
DEMO_MODE=1 DATABASE_PATH=/tmp/concert-demo.sqlite AUTH_PATH=/tmp/concert-demo-auth.json pnpm dev
```

The demo seeds 11 artists and a dozen Cologne-area shows, including one unmatched artist in the review queue. Demo data is labelled in the header and footer.

## 5. Production on the LAN

```sh
pnpm build
APP_ORIGIN=http://<laptop-ip>:3000 SERVE_STATIC=1 pnpm start
```

Open `http://<laptop-ip>:3000` on the phone. The Node process serves both the built client and `/api`. Keep the laptop firewall open for port 3000.

Do not use `vite preview` as the production story.

## 6. Re-authorizing

Spotify refresh tokens hard-expire after **6 months**. Refreshing does not extend them. When the API reports `needsReauth`, the UI shows a banner. Re-authorize on the desktop:

1. Open `http://127.0.0.1:3000/auth/login` (or click `Re-authorize` in Settings).
2. Approve the scopes.
3. The callback stores a new token and the banner clears.

The phone cannot complete OAuth because Spotify only accepts a loopback redirect.

## 7. Data and recovery

- SQLite: `data/concert-list.sqlite`
- Spotify refresh token: `data/auth.json` (`0600`)

On startup the database is integrity-checked. A corrupt database is renamed to `data/concert-list.corrupt-<timestamp>.sqlite` and recreated; the app shows a notice. A malformed auth file is backed up and you are asked to log in again.

Reset everything from Settings → `Reset local data`, or delete both files and restart.

## 8. Alternative source: JamBase

If Ticketmaster registration is not available to you, JamBase Data has a self-serve API: a 14-day trial with 1,000 calls and no credit card, then a free Developer plan (1,000 calls/month, non-commercial, 6-month future window, attribution required). The `ConcertSource` port in `src/server/source/` is designed for this adapter; it is not implemented yet.

## 9. Known constraints

- **Ticketmaster coverage**: it under-represents Eventim/DICE club shows. The footer says so. A `ConcertSource` port exists for a future JamBase adapter.
- **Followed playlists**: Spotify only exposes tracks of playlists you own or collaborate on. Followed playlists are listed in a notice; create a copy in Spotify to include them.
- **Far-future sparsity**: events 6–12 months out are often not announced yet. The list is sparse rather than wrong.
- **Rate limits**: Ticketmaster 2 requests/second is the safe ceiling; a full area scan is about 2 requests. If the quota is low, the list keeps its cache and shows a stale banner.
- **Effect UI is experimental**: `effect@4.2.0` is pinned exactly. Read `node_modules/effect/AGENTS.md` before upgrading.

## 9. Tests

```sh
pnpm typecheck
pnpm test
pnpm build
```
