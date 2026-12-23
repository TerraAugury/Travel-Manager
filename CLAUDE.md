# CLAUDE.md — Travel Manager

## Project Overview

A family's trips, flights, trains and hotels, as an app that also works offline.

**Stack:** Hono (Cloudflare Workers, ESM) · Cloudflare D1 (SQLite) · Cloudflare Pages · vanilla JS frontend

---

## Repository Rules (from Agents.md)

- **200-line hard limit** on every source, config, and documentation file.
  Split into smaller modules if a change would exceed this.
- **Never commit secrets.** Use `.env` (gitignored); commit only `.env.example`
  with placeholder values. Rotate any accidentally exposed secrets immediately.
- **No generated artifacts, caches, local DB files, or logs** in git.
- **Small, focused commits** with clear messages.

---

## Architecture

```
/
├── frontend/         Cloudflare Pages frontend (API-backed, modular ESM)
│   ├── wrangler.toml Pages config: the binding `API` leads to the Worker
│   ├── _routes.json  Which requests run a Pages Function
│   ├── _headers      Security headers for Pages
│   └── src/          api.js · state.js · forms.js · render.js · ...
├── backend/          Cloudflare Worker (Hono)
│   ├── wrangler.toml Wrangler config (D1 binding, compatibility flags)
│   ├── migrations/   001_initial_schema.sql · ...
│   └── src/          routes/ · repositories/ · services/ · auth/ · cli/
├── scripts/          Smoke test, secret scan, offline file list
└── .github/workflows/ci.yml
```

The Worker has no public address; the website passes `/api` on to it. It serves `POST /api/auth/*`, `GET|POST|PATCH|DELETE /api/trips/*`,
`/api/sync/trips` (legacy bridge), `/api/flights/lookup?fn=XX123[&provider=flightera][&date=YYYY-MM-DD]` (AeroDataBox by default, or Flightera; keys in Cloudflare secrets),
`/api/trains/stations`, `/api/trains/search` and `/api/trips/:id/trains/:id/live` (Transitous; on only with `TRANSITOUS_CONTACT`),
and `/api/health`.

---

## Development Commands

### Backend (`cd backend`)

```bash
npm install
npm run dev              # wrangler dev (local Worker + D1)
npm run migrate:local    # wrangler d1 migrations apply --local
npm run migrate:remote   # wrangler d1 migrations apply --remote
npm run -s seed:admin    # prints SQL for wrangler d1 execute --file
npm run seed:demo        # three made-up trips in the local database
npm run lint             # node --check on all source files
npm test                 # node --test
npm run build            # lint + test
```

### Frontend (`cd frontend`)

```bash
npm run lint         # node --check on all source files
npm test             # node --test test/*.test.js
npm run build        # lint + test
npm run offline-list # after changing served files: updates list + version in sw.js
```

### Cloudflare Deployment

```bash
# One-time setup: create D1 database
wrangler d1 create travel-manager
# Paste the database_id into backend/wrangler.toml

# Apply migrations
cd backend && npm run migrate:remote

# Seed admin user
ADMIN_EMAIL='admin@example.com' ADMIN_PASSWORD='...' npm run -s seed:admin > admin.sql
wrangler d1 execute travel-manager --remote --file admin.sql && rm admin.sql

# Optional: enable flight lookup and live status (AeroDataBox via RapidAPI)
wrangler secret put AERODATABOX_API_KEY

# Deploy Worker
cd backend && npm run deploy

# Then the website
cd frontend && npx wrangler pages deploy . --project-name my-travel-manager --branch main
```

### Smoke test

```bash
# Against a running app; the sign-in comes from .env
API_BASE_URL=https://<your-project>.pages.dev/api scripts/smoke-api.sh
```

---

## Validation Checklist (run before opening/updating PRs)

| Changed area | Commands |
|---|---|
| `backend/` | `npm run lint` · `npm test` · `npm run build` |
| `frontend/` | `npm run lint` · `npm test` · `npm run build` |
| `scripts/` | `for f in dev.sh scripts/*.sh; do bash -n $f; done` · `scripts/test-security-scan.sh` |
| Any PR | `scripts/security-scan.sh` · `npm audit` (if deps changed) |

CI runs all four jobs automatically: `backend`, `frontend`,
`infra_and_scripts`, `security`.

---

## Security Baseline

- Parameterized queries only — no string-built SQL.
- Escape all untrusted output rendered into HTML (XSS prevention).
- Validate and sanitize all external input before use.
- Never log tokens, passwords, or personal identifiers.
- Pin dependency versions.
- Run `scripts/security-scan.sh` (ripgrep-based secret scan) before every push.
- Third-party API keys (e.g. `AERODATABOX_API_KEY`) go in Cloudflare secrets
  (`wrangler secret put`) for production and in `.dev.vars` (gitignored) for
  local dev. Never hardcode or commit them.
