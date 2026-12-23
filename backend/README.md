# Backend — Cloudflare Worker (Hono + D1)

Hono-based API running on Cloudflare Workers backed by Cloudflare D1 (SQLite).

## Local development

```bash
cd backend
npm install

# Apply migrations to the local D1 replica
npm run migrate:local

# Start the local Worker + D1 (hot-reload via wrangler dev)
npm run dev
```

Optional secrets for local dev — copy `.dev.vars.example` to `.dev.vars`:

```bash
cp .dev.vars.example .dev.vars
# edit .dev.vars and fill in values (e.g. AERODATABOX_API_KEY)
```

`.dev.vars` is gitignored and loaded automatically by `wrangler dev`.

## Remote deployment

```bash
# One-time: create D1 and paste its ID into wrangler.toml
wrangler d1 create travel-manager

npm run migrate:remote   # apply migrations to production D1

# Make the first user
ADMIN_EMAIL='admin@example.com' ADMIN_PASSWORD='...' npm run -s seed:admin > admin.sql
wrangler d1 execute travel-manager --remote --file admin.sql && rm admin.sql

npm run deploy
wrangler secret put AERODATABOX_API_KEY   # optional — see below
```

## Validation

```bash
npm run lint   # node --check on all source files
npm test       # node --test
npm run build  # lint + test (run before every PR)
```

## Using the API

All paths below start with `/api` at the address of the website: the Worker has none of its own.
Every request but the login and `/health` needs the token, which lasts 30 days.

```bash
APP=http://localhost:8788   # or https://my-travel-manager.pages.dev
curl -X POST $APP/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"choose-one"}'          # { "token": "..." }
curl $APP/api/trips -H 'Authorization: Bearer <token>'
```

After five wrong passwords in an hour, an account has to wait for the rest of that hour (429). Errors come as `{ "error": "..." }`.

## Auth endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/auth/login` | Returns `{ token }` |
| `GET`  | `/auth/me` | Returns current user |
| `POST` | `/auth/logout` | Revokes session token |

## Trip & event endpoints

| Method | Path |
|--------|------|
| `GET` / `POST` | `/trips` |
| `PATCH` / `DELETE` | `/trips/:tripId` |
| `POST` | `/trips/:tripId/merge` |
| `GET` / `POST` | `/trips/:tripId/flights` |
| `PATCH` / `DELETE` | `/trips/:tripId/flights/:flightId` |
| `GET` / `POST` | `/trips/:tripId/trains` (a `POST` takes `{ trains: [...] }`, 1 to 8) |
| `PATCH` / `DELETE` | `/trips/:tripId/trains/:trainId` |
| `POST` | `/trips/:tripId/trains/:trainId/live` |
| `GET` / `POST` | `/trips/:tripId/hotels` |
| `PATCH` / `DELETE` | `/trips/:tripId/hotels/:hotelId` |
| `GET` | `/trips/:tripId/passengers` |

## Flight lookup (AeroDataBox, or Flightera)

```
GET /flights/lookup?fn=BA234&date=2027-03-05[&provider=flightera]
Authorization: Bearer <token>
```

Proxies AeroDataBox (the default) or Flightera server-side so the API key is
never exposed to the browser. Returns a snake_case object matching the flight
schema; the frontend uses it to auto-fill the Add Flight form.

Returns `503` if the secret is unset — the feature degrades gracefully.

To get a key for AeroDataBox:

1. Make an account at [RapidAPI](https://rapidapi.com/aedbx-aedbx/api/aerodatabox), on the page of AeroDataBox.
2. Subscribe to its free plan, **Basic**: 400 units a month ([prices](https://aerodatabox.com/pricing/)). A lookup can cost several units.
3. Copy the key that the page shows as `X-RapidAPI-Key`.
4. Online: `npx wrangler secret put AERODATABOX_API_KEY`, and paste it when asked.
   On your computer: put it into `.dev.vars`, see [Local development](#local-development), and restart the app.

Flightera is a second source, chosen in Settings. Its key comes from RapidAPI too: `FLIGHTERA_API_KEY`.

## Train search and live status (Transitous)

```
GET /trains/stations?q=Hamburg        or ?at=53.55,10.01
GET /trains/search?from=53.55,10.01&to=48.14,11.56&date=2027-02-17&time=09:00&tz=Europe/Berlin[&cursor=...]
```

[Transitous](https://transitous.org/api/) is free and needs no key, but it is for open-source,
non-commercial apps, and wants a contact in every request. Set `TRANSITOUS_CONTACT` to an email
address or website. Without it these routes and `/live` return `503`, and trains are added by hand.
Its rules ask that the source code of the app is public: keep a changed copy public too.

Only coordinates, dates and trip ids are sent to Transitous, never a Passenger or a Trip.

## Legacy sync bridge

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/sync/trips` | Export in legacy JSON format |
| `PUT` | `/sync/trips` | Import from legacy JSON array |

## Health endpoints

- `GET /health`
- `GET /health/db`
