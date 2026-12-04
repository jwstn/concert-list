# Concert event data sources for a Cologne-area personal app

**Research date:** 2026-12-04 · **Scope:** upcoming concerts within ~100 km of Cologne (50.9375, 6.9603), for a known set of ~300 artists from a Spotify library, 12-month horizon. TypeScript/Effect, single user, non-commercial.

---

## Headline conclusion

**Use the Ticketmaster Discovery API as the always-available baseline, and JamBase Data (free Developer tier) as the coverage layer.** Ticketmaster is the only source that is free, instantly accessible, licensed, and supports a true "all music events in a lat/long radius" query — measured live at **248 music events within 100 km of Cologne for the next 12 months**, retrievable in **2 requests**. But it is a *ticketing-platform* catalogue, not the market: two spot-checked Cologne club shows (SLANDER at Bootshaus, Kafvka at Die Kantine) are absent from Ticketmaster while present on Songkick, one sold via ticket.io and one via Eventim. JamBase's free tier aggregates **Eventim, DICE and Ticketmaster** and offers area and artist-name batch queries at 1,000 calls/month, but caps future events at **6 months** and its NRW coverage is unverified.

Bandsintown and Songkick — the two best artist-following databases — are **not available to a personal project**: Bandsintown explicitly rejects personal/educational requests, and Songkick requires a paid partnership licence and rejects hobbyists. SeatGeek is US-only, DICE has no discovery API, and Eventim exposes no public API.

**Actionable decision:** ship Ticketmaster first (a day of work, zero cost, no approval), then run a 14-day JamBase trial against the same 300 artists. If JamBase finds materially more NRW shows and the 6-month horizon is acceptable, make JamBase primary. Do not build on scraping Eventim or DICE.

---

## Method & sources

- Read official API docs, pricing pages, FAQs and terms of service; where docs were JS-rendered or bot-blocked, probed the endpoints directly and recorded HTTP status/body.
- Ran **live read-only queries** against Ticketmaster Discovery using the sample API key published in Ticketmaster's own "Locate Events on a Map" tutorial. All counts below are reproducible with any free key; the sample key is shared/public and was used sparingly (<25 calls total).
- Cross-checked two Cologne club listings on Songkick's public event pages.
- Anything I could not verify is marked **[unverified]** and repeated in *Open questions*.

All URLs and access dates are in **Sources** at the end.

---

## 1. Ticketmaster Discovery API v2

### Access and cost
- **Free.** Register at `developer-account.ticketmaster.com`; a default application is created and its **Consumer Key is the API key**, passed as `?apikey=`. No credit card, no approval queue. ([TM tutorial](https://developer.ticketmaster.com/products-and-docs/tutorials/events-search/search_events_in_location.html))
- Default quota: **5,000 calls/day**. Observed response headers: `Rate-Limit: 5000`, `Rate-Limit-Available`, `Rate-Limit-Reset`, `Rate-Limit-Over`.
- **Rate-limit conflict in Ticketmaster's own docs:** the Discovery API page says **5 requests/second**; the FAQ says **2 requests/second**. Treat **2 rps** as the safe ceiling. Flagged in *Open questions*.
- **Deep paging:** docs say only the first 1,000 items are retrievable (`size × page < 1000`). Empirically this is a *soft* limit: `page=5&size=200` returned **HTTP 200 with no `_embedded` block** rather than an error. Cap locally at 1,000 items and slice by date if you ever exceed it.
- Page size: **200 is accepted**; `size=500` and `size=1000` are rejected with `400 Query param "size" must be less than 200`. Docs do not state a maximum.

### Query model — area vs artist
Area search works exactly as needed:

```
GET https://app.ticketmaster.com/discovery/v2/events.json
  ?apikey=…
  &geoPoint=u1hcy                 # geohash (latlong is deprecated)
  &radius=100&unit=km
  &classificationName=music
  &startDateTime=2026-12-04T00:00:00Z
  &endDateTime=2027-12-04T00:00:00Z
  &size=200&page=0
```

- `latlong=50.9375,6.9603` still works but is **deprecated**; `geoPoint` takes a geohash. I verified equivalence: the same query via `latlong` and via `geoPoint=u1hcy` both returned **248** events, so `radius` is applied around the geohash centre.
- `unit` accepts `miles` (default) or **`km`**.
- `countryCode=DE` composes with the radius (AND), useful if you want to exclude the Belgian/Dutch border venues.
- **`marketId=210` ("Germany" in the supported-markets table) returns 0 events** for every combination I tried, while `countryCode=DE` returns 1,051. Do **not** use `marketId` for Germany; use geo + country.
- **Artist queries:** `attractionId` accepts a **comma-separated list and ORs them** — verified with 2 IDs and with **50 IDs in one request** (HTTP 200, 1,081 events). Combine with `geoPoint`/`radius` to constrain to the area. This makes batched per-artist checks cheap, though an area scan is still simpler.
- Sort options include `distance,asc`; events then carry `distance` (e.g. `1.07`) and `units` (`"KILOMETERS"`).

### Live NRW coverage measurement (2026-12-04 → 2027-12-04)

| Query (100 km around Cologne) | Events |
|---|---|
| `classificationName=music` | **248** |
| all classifications | 585 |
| music, next 90 days only | 100 |
| music, `countryCode=DE` + radius | 181 |
| music, all of Germany (`countryCode=DE`) | **1,051** |

Composition of the 248: **181 DE, 60 BE, 7 NL** (Liège/Hasselt/Eupen/Maastricht are inside 100 km). Month distribution: Dec 29, Jan 17, Feb 52, Mar 38, Apr 42, May 25, Jun 22, Jul 9, Aug 1, Sep 8, Oct 3, Nov 2. The thin far-future months are **not** a data bug — listings are announced progressively, so a 12-month pull is always incomplete and must be refreshed.

Quality of the 248 records:
- venue lat/long present: **248/248**
- `event.url` (ticket link) present: **248/248**
- at least one attraction object: **246/248**
- `priceRanges` present: **0/248** → do not rely on Ticketmaster for pricing in DE
- status: 221 `onsale`, 7 `offsale`, 14 `rescheduled`, 2 `postponed`, 4 **`cancelled`**
- duplicates: 248 events → 233 unique date+venue+headliner, 231 unique attraction+date+venue. The delta is "Premium Packages" / "VIP Upgrades" listings that duplicate the real show. Dedupe on `(headlinerAttractionId, localDate, venueId)`.

### Response shape (trimmed, observed)

```json
{
  "name": "Allie Sherlock",
  "id": "Z698xZC2Z1Ap0sZS",
  "url": "https://www.ticketmaster.de/event/…",
  "distance": 1.07,
  "units": "KILOMETERS",
  "dates": {
    "start": { "localDate": "2027-05-18", "localTime": "20:00:00", "dateTime": "2027-05-18T18:00:00Z" },
    "timezone": "Europe/Berlin",
    "status": { "code": "onsale" }
  },
  "classifications": [{
    "primary": true,
    "segment": { "id": "KZFzniwnSyZfZ7v7nJ", "name": "Music" },
    "genre":   { "id": "KnvZfZ7vAev", "name": "Pop" }
  }],
  "sales": { "public": { "startDateTime": "2026-11-20T09:00:00Z" } },
  "_embedded": {
    "venues": [{
      "id": "Z598xZC2ZAkA1", "name": "Gloria",
      "city": { "name": "Cologne" },
      "country": { "name": "Germany", "countryCode": "DE" },
      "postalCode": "50667",
      "location": { "longitude": "6.94502", "latitude": "50.93752" }
    }],
    "attractions": [{
      "id": "K8vZ917q1g7", "name": "Allie Sherlock",
      "classifications": [{ "segment": { "name": "Music" }, "type": { "name": "Individual" } }]
    }]
  }
}
```

Notes that matter for code:
- Venue lat/long values are **strings**, not numbers.
- German venues omit the `state` object, so **`stateCode` filtering for NRW is not possible**; use coordinates/distance or `countryCode`.
- Docs list the status enum as `canceled`; the live API returned **`cancelled`**. Accept both.
- With *my own* key, `url` should be a direct `ticketmaster.de` link. The tutorial sample key has an Impact affiliate publisher attached, so its URLs were wrapped in `ticketmaster.evyy.net`. Do not persist the sample key's URLs; generate your own and verify the host.

### Artist identity
- `/discovery/v2/attractions.json?keyword=…` returns a stable Ticketmaster `id` (e.g. `K8vZ917KAA7` for SLANDER, `K8vZ917CWCf` for Die Ärzte), plus `upcomingEvents` counts per source. The same ID appears in `event._embedded.attractions[].id`, so it is a reliable join key once resolved.
- Search is **diacritic-insensitive**: `keyword=Die Ärzte` and `keyword=Die Arzte` both return the same record, whose canonical `name` is the ASCII **"Die Arzte"**. If you match Spotify names byte-for-byte you will miss it — normalise both sides.
- There is **no Spotify → Ticketmaster ID mapping**. You must resolve names yourself (see *Artist matching*).

### Terms of Service constraints
From Ticketmaster's General Terms of Use (last updated 2023-06-27):
- **Caching is allowed** "other than for reasonable periods in order to provide the service you are providing" — a 24 h cache for a personal app is comfortably inside this.
- You must **remove Event Content within 24 hours** if the owner asks.
- You may not build an app that **replicates the essential Ticketmaster UX**, and may not **derive revenues** from the API except as permitted.
- Ticketmaster reserves the right to **rate-limit or block applications making large numbers of calls not primarily in response to direct user actions**. A 2-request nightly sync is negligible, but this clause means a high-frequency background crawler is technically at risk.
- No explicit attribution clause in the general ToS, but Event Content and images remain Ticketmaster's/organisers'; don't reuse artist images without rights.

**Verdict:** viable and low-risk for a single-user, non-commercial app.

### The Germany-specific API is closed
The **International Discovery API** (`app.ticketmaster.eu/mfxapi/v2`) covers Germany, takes `lat`/`long`/`radius` in **km**, and allows up to 250 rows — but the docs state: *"We are no longer accepting new API key requests for the International Discovery API."* Use the global Discovery API instead.

---

## 2. Bandsintown

**Status: not available to this project.**

- The API is **artist-based only**: `GET rest.bandsintown.com/artists/{name|id_…|fbid_…}/events?app_id=…`. There is no area/radius endpoint. ([Bandsintown API docs](https://help.artists.bandsintown.com/en/articles/9186477-api-documentation))
- **Artist keys**: an artist/manager can generate a key in Bandsintown for Artists; *"Each API Key is linked to a single artist unless authorized otherwise."* ([What is the Bandsintown API?](https://help.artists.bandsintown.com/en/articles/7053475-what-is-the-bandsintown-api))
- **Multi-artist access** requires the API access request form and review by their integrations team.
- Explicit exclusion: *"We do not accept requests for personal or educational projects, and we do not offer public keys for any artist."* A single-user personal app is exactly what they reject.
- Unauthenticated probe: `GET rest.bandsintown.com/artists/Metallica?app_id=test` → **403** `"User is not authorized to access this resource with an explicit deny in an identity-based policy"` — the endpoint is gated at the API gateway, not merely parameter-checked.
- Data use is governed by their separate [data applications terms](https://corp.bandsintown.com/data-applications-terms) (linked, not read in full).

**Cost:** none published; access is partnership-gated. **Query model:** artist only. **Coverage in NRW:** likely strong (it is a fan/artist-sourced database) but untestable without a key. **Ticket links:** returned in `offers[]`. **Verdict:** best-in-class for artist following, unusable here.

---

## 3. Songkick

**Status: technically capable, commercially closed.**

- Songkick's developer page states the API is subject to *"the standard terms of our partnership agreement and a license fee"* and *"We are currently not approving API requests for student projects, educational purposes or hobbyist purposes."* ([songkick.com/developer](https://www.songkick.com/developer))
- The API does support the query shape we want: **artist calendar, venue calendar, metro-area calendar, user calendar** ([upcoming-events docs](https://www.songkick.com/developer/upcoming-events)). Cologne has metro area ID **28456** (`/metro-areas/28456-germany-cologne`), so a licensed integration could do one area query.
- Coverage is visibly better than Ticketmaster for Cologne clubs: the public Cologne page listed SLANDER at Bootshaus (20 Mar 2027, tickets via **ticket.io**) and Kafvka at Die Kantine (23 Oct 2027, tickets via **Eventim DE**) — both absent from the Ticketmaster area query.
- **Cost:** licence fee, negotiated; no public price. **Artist identity:** Songkick artist IDs. **Verdict:** would be the best single source if it were licensable to an individual; it is not.

---

## 4. JamBase Data API (v3)

**Status: the strongest realistic second source.**

- **Access:** API key via Bearer token; 14-day trial, no credit card. ([Getting started](https://data.jambase.com/api/docs/getting-started))
- **Pricing / quotas** ([pricing](https://data.jambase.com/pricing), [rate limits](https://data.jambase.com/api/docs/rate-limits)):

| Plan | Price | Quota | Rate | Future window | Notes |
|---|---|---|---|---|---|
| Developer | **$0/mo** (then $0.05/call over 1,000) | **1,000 calls/mo** | 3,600/hr, 120/min | **6 months** | **Non-commercial**, attribution required |
| Startup | $500/mo ($6,000/yr) | 20,000/mo | 7,200/hr | unlimited | commercial |
| Pro | $1,500/mo | 50,000/mo | 18,000/hr | unlimited | 3 yr past |
| Pro+ | $2,500/mo | 150,000/mo | 36,000/hr | unlimited | full history |

- **Coverage:** JamBase lists **Eventim, DICE and Ticketmaster** among its sources and claims global show listings. Its own numbers: 5M+ performances, 2.8M+ shows, 616K artists, 91K venues. ([Our data](https://data.jambase.com/data)) This is the main reason it is attractive for Germany — it normalises the Eventim/DICE inventory Ticketmaster lacks.
- **Query model:**
  - Area: `GET /v3/events?geoMetroId=…` or `geoCityId=…`, plus `geoStateIso`, `geoCountryIso2`. City/metro IDs are resolved via a Search Cities endpoint.
  - Artist: `GET /v3/events?artistId=…`, or **`artistName=A|B|C`** — multiple names separated by a pipe are OR-ed. This makes 300 artists cheap to sweep.
  - Pagination `page`/`perPage`, **max 100**. ([Search docs](https://data.jambase.com/api/docs/search))
  - Delta sync via `dateModifiedFrom`; `GET /v3/quota` is free. ([Rate limits](https://data.jambase.com/api/docs/rate-limits))
- **Artist identity:** stable `jambase:` IDs and **reverse ID lookup from Spotify** (`/v3/{family}/id/spotify:{id}`) — the cleanest Spotify bridge of any source. Note the pricing table shows "External IDs in responses" only on paid plans, while the data page says reverse lookup works on every plan; **[unverified]** which applies to the free tier.
- **Ticket links:** yes, as `offers[]` with seller and URL; free plan bullets explicitly include "ticket links".
- **Terms:** attribution required; Developer plan is non-commercial. Review the [developer terms](https://data.jambase.com/legal/developer-terms) before shipping.
- **Caveat:** the free tier's **6-month future window** conflicts with a 12-month requirement. Whether a second query with `startDate=+6mo&endDate=+12mo` is permitted, or rejected by the "Future Events 6 Months" guard, is **[unverified]** and must be tested in the trial.
- **Coverage in NRW is [unverified]** — JamBase's global source list is promising but does not prove Cologne-level density.

---

## 5. SeatGeek

**Status: not usable for Germany.**

- SeatGeek's developer page describes its API as *"the canonical dataset of live events in **America**"* ([seatgeek.com/build](https://seatgeek.com/build), retrieved via search snippet — direct fetch returned **403**).
- The developer portal exists ([portal.seatgeek.com/apis](https://portal.seatgeek.com/apis)), API-key based, with [API terms](https://seatgeek.com/api-terms). Current free-tier limits could not be verified because the docs are JS-gated/blocked.
- SeatGeek's consumer business does not operate in Germany; there is no German inventory to query.
- **Verdict:** irrelevant for Cologne. **[unverified]** current rate limits and terms.

---

## 6. DICE

**Status: no public discovery API.**

- DICE exposes a **"Ticket Holders API"** — a GraphQL API at `partners-endpoint.dice.fm/graphql` for *partners* to query attendees/tickets for **their own** events. It is not an event-discovery API. ([DICE partner API docs](https://partners-endpoint.dice.fm/graphql/docs/index.html))
- No public event search API is documented; DICE's consumer app uses an undocumented GraphQL endpoint. DICE inventory reaches JamBase through a data partnership, which is the compliant way to get it.
- **Verdict:** do not build against it; if you need DICE shows, use JamBase.

---

## 7. Eventim, konzertkasse.de and German ticketing sites

**Status: no public APIs.**

- **Eventim (CTS Eventim)** — Germany's dominant ticketing platform. No developer portal or public discovery API was found:
  - `api.eventim.com` exists but returns Kong `404 {"message":"no Route matched with those values"}` for `/`, `/docs`, `/v1/`, `/swagger-ui.html` — i.e. no public routes/docs.
  - `pft.eventim.com` is a **login-gated "CTS Partner Feed Tool"** for managing partner feeds (title: *"CTS Eventim application for managing partner feeds"*).
  - `eventim.de` has an affiliate/partner inquiry programme ([eventim.de/campaign/eventim-partner](https://www.eventim.de/campaign/eventim-partner/), indexed; direct fetch timed out/bot-blocked). The affiliate route gives tracked links, not event data.
  - Consumer pages are bot-protected; scraping would breach their terms. The exact prohibition clause could not be retrieved. **[unverified]**
- **konzertkasse.de** — affiliate programme via Awin, advertises "100,000 events nationwide"; no API. ([Awin profile](https://ui.awin.com/merchant-profile/13738), secondary)
- **Implication:** the German market's largest inventory is reachable only through (a) JamBase's Eventim data partnership, or (b) individual venue/promoter feeds. Treat direct Eventim integration as unavailable.

---

## 8. Aggregator comparison

| Source | Public API | Cost | Quota | **Area query** | **Artist query** | Stable artist IDs | NRW coverage | Ticket links | Personal use |
|---|---|---|---|---|---|---|---|---|---|
| **Ticketmaster Discovery** | Yes | Free | 5,000/day; 2–5 rps | **Yes**, lat/long + km radius | Yes, `attractionId` (batchable) | Yes (TM IDs) | Measured 248/12 mo; misses club/Eventim shows | Yes (`url`) | Yes, caching allowed |
| **JamBase** | Yes | Free tier | 1,000/mo | **Yes**, city/metro ID | Yes, `artistName` pipe | Yes (JBD IDs) + Spotify lookup | **[unverified]**, aggregates Eventim/DICE/TM | Yes | Yes (non-commercial, attribution) |
| **Bandsintown** | Gated | Partnership | n/a | **No** | Yes | Yes (BIT IDs) | Likely strong | Yes | **No — rejects personal** |
| **Songkick** | Gated | Licence fee | n/a | **Yes**, metro area | Yes | Yes (SK IDs) | Strong | Yes | **No — rejects hobby** |
| **SeatGeek** | Yes | Free tier | [unverified] | Yes (US) | Yes | Yes | **None (US)** | Yes | Irrelevant |
| **DICE** | Partner-only | n/a | n/a | No | No | — | Strong for clubs | — | No |
| **Eventim** | No | — | — | No | No | — | Market leader | — | No (scrape = breach) |
| **konzertkasse.de** | No | — | — | No | No | — | Long tail | Affiliate only | No |

**"All music events in an area" in one query:** only **Ticketmaster**, **JamBase**, and **Songkick** support it. Of those, only Ticketmaster and JamBase are realistically obtainable for an individual.

---

## 9. Quota math for 300 artists over 12 months

Assumptions: 100 km radius, `classificationName=music`, ~250 events per 12 months (measured), page size 200, 2 rps throttle.

| Strategy | Calls per full refresh | Ongoing volume | % of 5,000/day |
|---|---|---|---|
| **TM area scan** (2 pages) | **2** | 1 call/day for a rolling 90-day window (100 events → 1 page) | **0.02 %** |
| TM area scan, monthly windows (safer against future growth) | 12 | 12 per monthly full refresh | 0.24 % |
| TM batched artist check (50 IDs/request) | **6** (verified 50 IDs work) | 6/week ≈ 26/mo | 0.02 % |
| TM naive per-artist per-month | **3,600** | — | 72 % of one day's quota — still fits, but wasteful and fragile |
| TM one-time attraction resolution | 300 `/attractions?keyword=` calls | cached forever | 6 % once |

**Recommended shape:** one 12-month area scan (2 calls) on first run, then a 90-day rolling scan once or twice a day (1 call each) plus a weekly 12-month reconciliation (2 calls). That is **~60–120 calls/month, ~1–2 % of the daily quota**, well inside the "not a large number of calls" safe zone in the ToS.

**JamBase free tier (1,000/mo):**
- Area seed: ~20 pages per 6-month window (assuming ~2,000 Cologne-area events/6 mo — an estimate), × 2 windows = ~40 calls.
- Daily delta via `dateModifiedFrom`: 1–3 pages/day ≈ 30–90 calls/mo.
- Or artist sweep: `artistName=A|B|…` at ~20 names/request = **15 calls per sweep**; weekly = ~65/mo.
- All comfortably inside 1,000/mo. The binding constraint is the **6-month horizon**, not the quota.

---

## 10. Recommendation (judgement, not fact)

### Primary: Ticketmaster Discovery API
Why:
1. **Zero-friction access** — free key, no approval, no card, documented, stable.
2. **True area query in km** — the whole 12-month, 100 km music set is 2 requests; no per-artist fan-out, and support acts are captured automatically.
3. **Every field you need** — venue coordinates, event status, attraction IDs, ticket URLs, classifications.
4. **ToS-compatible caching** for a personal, non-commercial app.

Known weakness: it is a Ticketmaster-catalogue view. Measured 248 events/100 km/12 mo, and it missed both spot-checked club shows. Expect Ticketmaster to over-represent arena/theatre tours and under-represent Eventim/DICE club gigs.

### Fallback / coverage layer: JamBase Data, free Developer tier
Why:
1. It **normalises Eventim, DICE and Ticketmaster**, directly addressing the gap above.
2. Free tier's 1,000 calls/mo is ample for either an area sync or a 15-request artist sweep.
3. Stable JamBase IDs and a **Spotify reverse lookup** solve the identity problem that Ticketmaster cannot.
4. Ticket links and event status included.

Constraints: 6-month future window, attribution required, non-commercial only, NRW density unproven.

### Decision rule
Run a 14-day JamBase trial on the same 300 artists. If JamBase surfaces **≥2× the NRW shows Ticketmaster does** (or fills the club-venue gap), make JamBase primary for the 0–6 month window and keep Ticketmaster as the 6–12 month / fallback source. If JamBase's NRW density is poor, keep Ticketmaster and accept the blind spot, or add a small set of venue iCal feeds for the ten venues that matter most to you.

### Do not use
- **Bandsintown** — explicitly rejects personal projects.
- **Songkick** — paid licence, rejects hobbyists.
- **Eventim / DICE scraping** — no API, terms risk, brittle.
- **SeatGeek** — no German inventory.

---

## 11. Artist matching (the real integration cost)

There is no Spotify→Ticketmaster mapping, and name matching is deceptively hard:

- **Normalise** both sides: Unicode NFKD, strip diacritics, lowercase, collapse punctuation/whitespace, drop leading "the", strip `feat.`/`ft.`/`with` tails.
- **Alias table** is mandatory. Ticketmaster stores **"Die Arzte"** (ASCII) while Spotify stores **"Die Ärzte"**; both normalise to `die arzte`, which works — but many German acts have official vs. ASCII vs. abbreviated variants that will not.
- **Disambiguate** with: `classifications[].segment == Music`, `countryCode`, `upcomingEvents`, and genre overlap. Tribute/cover bands are the main false-positive class (e.g. "The Midnight Slander" vs "SLANDER").
- **Resolve once, cache the ID**: `/attractions?keyword=` → pick best candidate → store `spotifyArtistId ↔ ticketmasterAttractionId`. Then verify with `attractionId=<id>&geoPoint=…&radius=…`.
- Keep a **manual override file** for the handful of artists that matter most; 300 artists is small enough to review mismatches once.
- JamBase's `spotify:` reverse lookup is the only clean automated bridge; if you adopt JamBase, use it and skip fuzzy matching for resolved artists.

---

## 12. Open questions / risks

1. **Rate limit conflict (Ticketmaster):** 5 rps (Discovery page) vs 2 rps (FAQ). Throttle to 2 rps; no practical impact.
2. **Ticketmaster coverage bias is quantified only by two spot checks.** Validate against your actual 300-artist library before committing. Suggested metric: % of artists with ≥1 NRW show in 6 months, TM vs JamBase.
3. **JamBase NRW density and free-tier horizon** are unverified. The trial is the only way to settle both. Specifically test whether `startDate=+6mo&endDate=+12mo` is rejected by the 6-month guard.
4. **JamBase external-ID availability on the free plan** is contradictory between the pricing table and the data page. Verify `spotify:` lookup works before relying on it.
5. **Eventim terms** could not be retrieved (bot protection). The absence of a public API is verified; the exact anti-scraping clause is not.
6. **SeatGeek docs** could not be loaded (403); its rates/terms are unverified, but irrelevant to Germany.
7. **Ticketmaster `event.url` host with your own key** — confirm it is a direct `ticketmaster.de`/`.be`/`.nl` link, not affiliate-wrapped. The sample key's URLs were wrapped.
8. **Far-future undercount:** a 12-month pull today will look sparse after ~6 months out because events are not yet announced. Refresh regularly and show "not yet announced" rather than treating absence as "no concert".
9. **Pricing data is absent** from Ticketmaster DE results (0/248) — do not design a price feature on it.
10. **No NRW state code** in German venue payloads — geo filtering only.
11. **Duplicate package listings** (~6 %) will double-show unless deduped.

---

## Sources

All accessed **2026-12-04**.

### Primary — Ticketmaster
- Discovery API v2 documentation (params, quotas, deep paging, supported countries/markets): <https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/>
- Developer FAQ (2 rps / 5,000 per day, markets, Discovery Feed): <https://developer.ticketmaster.com/support/faq/>
- General Terms of Use (last updated 2023-06-27; caching, 24 h removal, rate-limit clause): <https://developer.ticketmaster.com/support/terms-of-use/>
- Tutorial "Locate Events on a Map" (free key signup, lat/long + radius example): <https://developer.ticketmaster.com/products-and-docs/tutorials/events-search/search_events_in_location.html>
- International Discovery API (Germany coverage, km radius, **closed to new keys**): <https://developer.ticketmaster.com/products-and-docs/apis/international-discovery/v2/>
- Live API measurements: `GET https://app.ticketmaster.com/discovery/v2/events.json` with the tutorial's public sample key, 2026-12-04 (≈25 read-only calls).

### Primary — Bandsintown
- "What is the Bandsintown API?" (single-artist keys; multi-artist approval; rejects personal/educational): <https://help.artists.bandsintown.com/en/articles/7053475-what-is-the-bandsintown-api>
- API documentation (artist-only endpoints, `rest.bandsintown.com`): <https://help.artists.bandsintown.com/en/articles/9186477-api-documentation>
- Data applications terms (linked, not read in full): <https://corp.bandsintown.com/data-applications-terms>

### Primary — Songkick
- Developer home (partnership agreement, licence fee, no hobbyist/student): <https://www.songkick.com/developer>
- Upcoming events (artist / venue / **metro area** calendars): <https://www.songkick.com/developer/upcoming-events>
- Cologne metro area (ID 28456): <https://www.songkick.com/metro-areas/28456-germany-cologne>
- Spot checks: SLANDER at Bootshaus, 20 Mar 2027, ticket.io — <https://www.songkick.com/concerts/43521945-slander-at-bootshaus>; Kafvka at Die Kantine, 23 Oct 2027, Eventim DE — <https://www.songkick.com/concerts/43544642-kafvka-at-die-kantine>

### Primary — JamBase
- Pricing (tiers, quotas, 6-month free window, attribution, non-commercial): <https://data.jambase.com/pricing>
- Getting started (Bearer auth, `geoMetroId`, v3.1.0): <https://data.jambase.com/api/docs/getting-started>
- Search (geo filters, `artistName` pipe, `perPage` max 100): <https://data.jambase.com/api/docs/search>
- Rate limits & quotas (hourly/minute/monthly, `dateModifiedFrom`, `/v3/quota`): <https://data.jambase.com/api/docs/rate-limits>
- Our data (Eventim/DICE/Ticketmaster sources, stable IDs, Spotify reverse lookup): <https://data.jambase.com/data>
- Developer terms (not read in full): <https://data.jambase.com/legal/developer-terms>

### Primary — DICE
- Ticket Holders GraphQL API (partner-only, attendee data — not discovery): <https://partners-endpoint.dice.fm/graphql/docs/index.html>

### Primary — SeatGeek
- Platform overview (US/"America" dataset; direct fetch returned 403, text via search snippet): <https://seatgeek.com/build>
- Developer portal: <https://portal.seatgeek.com/apis>
- API terms: <https://seatgeek.com/api-terms>

### Primary — Eventim / German ticketing
- Eventim partner programme (affiliate/inquiry; bot-blocked on direct fetch, indexed): <https://www.eventim.de/campaign/eventim-partner/>
- CTS Eventim partner feed tool (login-gated): <https://pft.eventim.com/>
- `api.eventim.com` (Kong gateway, no public routes/docs): <https://api.eventim.com/>
- CTS Eventim corporate site: <https://corporate.eventim.de/>

### Secondary — used only for gaps, labelled as such
- Awin merchant profile, Eventim DE affiliate programme ("Europas Marktführer"): <https://ui.awin.com/merchant-profile/11388>
- Awin merchant profile, konzertkasse.de ("100,000 events nationwide"): <https://ui.awin.com/merchant-profile/13738>
- DuckDuckGo HTML search results used to locate the above pages when site search was unavailable.
