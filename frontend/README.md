# Frontend — Cloudflare Pages (vanilla ESM)

Static frontend deployed to Cloudflare Pages. No bundler — plain ES modules
served directly by Pages. API calls go to the Cloudflare Worker via the
`/api/*` proxy defined in `_routes.json`.

## Structure

```
frontend/
├── index.html          App shell (single HTML file, no build step)
├── tokens.css          Colours, sizes and spacing; every other CSS file uses these
├── styles.css          Base elements: fields, dropdowns, switch, buttons, cards
├── layout.css          Header, offline banner, tab bar, Trips layout
├── tripTiles.css       Days with their boarding passes and hotel cards
├── trains.css          The train form
├── days.css            Days; calendar.css: its calendar view
├── upcomingToday.css   Upcoming and Today; map.css: Map
├── overlays.css        Dialogs; boot.css: the start screen
├── src/
│   ├── api.js          HTTP client for all Worker endpoints
│   ├── bootstrap.js    Wires state, session, actions and screens together
│   ├── bootstrapActions.js  What a User can do; recordActions.js: edit, delete and save a flight, train or hotel
│   ├── legacyTransferActions.js  Export JSON and Import JSON
│   ├── config.js       API_BASE and token storage key
│   ├── connection.js   Finds the Connections of each Passenger
│   ├── flight.js       One Flight shape and meaning of times for every screen
│   ├── flightCards.js  The boarding pass of Trips, Upcoming and Today
│   ├── flightLookup.js Lookup button of the flight form
│   ├── flightFallbackState.js  Messages of the flight form; what a failed lookup leaves
│   ├── formDialogs.js  Adds the dialogs of flights, trains and hotels
│   ├── forms.js        Form read/fill helpers
│   ├── insights.js     Loads and redraws the Days, Upcoming, Today, Map and statistics screens
│   ├── insightsModules/  Those screens; daycountScreen.js (Days) and mapScreen.js (Map) handle their own events
│   ├── lookupQuota.js  How many flight lookups are left, for Settings
│   ├── mergeTrip.js    Merge dialog: moves another Trip into the selected one
│   ├── offlineCache.js One User's data on this device, until they sign out
│   ├── overlay.js      Opening and closing dialogs, and their focus
│   ├── passengerPicker.js  Names to tap in the flight, train and hotel forms
│   ├── passes.js       One boarding pass per route, and which saved flights are the same
│   ├── people.js       One colour per Passenger, and their chip
│   ├── render.js       Draws the signed-in app from the state
│   ├── rows.js         Days, redraws and Copy buttons of boarding passes and hotel cards
│   ├── saves.js        One save at a time, and messages when an action fails
│   ├── session.js      Start, reconnect, stored Trips when offline, sign-in form
│   ├── shareOverlay.js Share dialog: who can edit this Trip, or all of them
│   ├── stationField.js A station in the train form: picked from the search, or typed
│   ├── state.js        In-memory app state (token, user, trips, …)
│   ├── train.js        A train in the shape of a Flight; legs.js: both, in the order they leave
│   ├── trainConnection.js  Which trains belong together
│   ├── trainDialog.js  Its markup; trainForm.js: fill and read; trainSearch.js, trainJourney.js: find one
│   ├── tripEventTiles.js  The days of a Trip, and its hotel cards
│   ├── tripFilter.js   Whose flights, trains and hotels of a Trip to show
│   ├── tripHeader.js   Name, dates and menu of the selected Trip
│   └── ui.js           Tabs, menus, dialogs and settings
├── functions/          Pages Functions: CSP nonce for /, API proxy
├── _routes.json        Routes / and /api/* to Pages Functions
└── _headers            Security headers (CSP, …)
```

## Development

```bash
cd frontend
npm install

npm run lint   # node --check on all source files
npm test       # node --test test/*.test.js
npm run build  # lint + test (run before every PR)

npm run offline-list  # update the offline file list and cache version in sw.js
```

Run `npm run offline-list` after any change to a served file or to the response
headers, and commit `sw.js` with it. Installed apps only pick up a change when
the version in `sw.js` changes; `npm test` fails if it is out of date.

To use the whole app, run `./dev.sh --migrate` in the root and open http://localhost:8788.

## Deployment

Merging deploys nothing: the Pages project is not connected to GitHub. Deploy by hand:

```bash
cd frontend
npx wrangler pages deploy . --project-name my-travel-manager --branch main
```

`functions/api/[[path]].js` passes `/api` on to the Worker through the service binding `API` in
`wrangler.toml`. The Worker has no public address, so deploy it **before** the website the first time.

Then check it with `scripts/smoke-api.sh`, and wait until Cloudflare serves the new files everywhere
(a minute or so) before opening an installed app: an update in between can mix old and new files.

If a file on the website was ever changed by someone else, putting the old one back is not enough: phones
keep what they have until the version in `sw.js` changes. Publish a new version. Old deployments also stay
online at their own addresses; delete one with a flaw in the dashboard.

The map loads its tiles from OpenStreetMap, which so sees the parts of the world you look at.

## Features

| Screen | Description |
|--------|-------------|
| Trips | One Trip at a time, day by day; its menu creates, shares, renames, merges and deletes |
| Days by country | Days per country for one Passenger and year, against 183 days (half a year), and per month |
| Days, calendar view | The year as a calendar: a colour and flag per day, split on travel days |
| Upcoming | All future flights and trains with their Trip, filterable by passenger |
| Today | Flights and trains of today and tomorrow, with live status on request |
| Map | Flight and train routes on a Leaflet map by year, Passenger and route, also full screen |
| Statistics | Totals across all trips, on the Trips screen |

### Flight number lookup (AeroDataBox, or Flightera)

Typing a flight number (e.g. `BA234`) and a travel date in the Add flight form and clicking
**Lookup** calls `GET /api/flights/lookup`. The Worker proxies the
provider chosen in Settings server-side (API key never reaches the browser) and the form
auto-fills airline, airports, IATA codes, and scheduled times.

Requires `AERODATABOX_API_KEY` (or `FLIGHTERA_API_KEY`) set as a Cloudflare secret in the Worker.
The button is always shown; if the secret is unset the Worker returns 503 and
the form shows an inline error — the feature degrades gracefully.

### Train search (Transitous)

**Add train** finds trains by station and date through the Worker, or takes one by hand. Without
`TRANSITOUS_CONTACT` in the Worker, the form goes to manual entry by itself; see `backend/README.md`.

This frontend needs a Worker that knows trains: apply migration `009` and deploy the Worker **before** this frontend.

## Security

All user-generated content rendered into HTML is escaped. The `_headers` file
sets `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`,
and `Referrer-Policy` at the Pages edge. `functions/index.js` adds a
random nonce to the policy on each request for `/`, which Cloudflare's injected
bot-detection script needs. Never put a fixed nonce in `_headers`.
