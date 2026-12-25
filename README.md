<img src=".github/icon.png" alt="" width="96">

# Travel Manager

[![CI](https://github.com/TerraAugury/travel-manager/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TerraAugury/travel-manager/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-orange)](LICENSE)
[![Written in JavaScript](https://img.shields.io/badge/code-JavaScript-f7df1e)](#learn-more)
[![Works on iPhone and computer](https://img.shields.io/badge/works%20on-iPhone%20%7C%20computer-blue)](#put-it-online)
[![Runs on Cloudflare's free plan](https://img.shields.io/badge/runs%20on-Cloudflare%20free%20plan-blue)](#put-it-online)

A family's trips in one place: flights, trains and hotels, who travels, and how many days each person
spends in which country. It is a web app that installs on a phone and also shows the trips offline.

- **Trips** day by day, with boarding passes, shared with other users if you like
- **Today** with live delays and platforms, **Upcoming**, a **Map**, and **Days by country** against 183 days
- Flights looked up by number, trains by station and date, or both typed by hand

<img src=".github/desktop.png" alt="On a computer: a trip day by day, and beside it its map, nights and booking codes" width="762">

<p>
<img src=".github/trip.png" alt="On a phone: the same trip with a flight, a train and a hotel" width="250">
<img src=".github/map.png" alt="The map with the routes of a year" width="250">
<img src=".github/days.png" alt="Days per country against 183 days" width="250">
</p>

It runs on Cloudflare's free plan: a Worker built with the [Hono](https://hono.dev) framework and a D1
database in `backend/`, and a website in plain JavaScript on Pages in `frontend/`.

## Try it on your computer

You need [Node](https://nodejs.org) 22 and a Mac or Linux terminal. No Cloudflare account.

```bash
git clone https://github.com/TerraAugury/travel-manager.git
cd travel-manager
./dev.sh --migrate
```

Leave it running. In a second terminal, in the same folder, make your user:

```bash
cd backend
ADMIN_EMAIL='you@example.com' ADMIN_PASSWORD='choose-one' npm run -s seed:admin > admin.sql
npx wrangler d1 execute travel-manager --local --file admin.sql && rm admin.sql
```

Open http://localhost:8788 and sign in. Later, start it with `./dev.sh`.

The app is empty at first. To look around, `npm run seed:demo` in `backend/` adds three made-up trips, on
your computer only. Run it again to put them back as they were; delete them in the app when you are done.

## Put it online

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up). In `backend/`, after `npm ci`:

```bash
npx wrangler login
npx wrangler d1 create travel-manager       # put the ID it prints into wrangler.toml, as database_id
npm run migrate:remote
npm run deploy                              # the Worker; it has no address of its own
```

Make your user as above, with `--remote` instead of `--local`. Then the website, in `frontend/`. Pages
names are shared by everyone, so choose your own, and write it into `frontend/wrangler.toml` too:

```bash
# npx may ask to download wrangler first: yes
npx wrangler pages project create my-travel-manager --production-branch main
npx wrangler pages deploy . --project-name my-travel-manager --branch main
```

Open the address that `project create` printed, like `https://my-travel-manager.pages.dev`. The one that
`deploy` prints, with a code in front, stays on that version for ever. On an iPhone, open it in Safari and
choose Share, Add to Home Screen.
More users: sign in and open **Users**.

Lookups are optional; without them you type flights and trains by hand. In `backend/`:

```bash
npx wrangler secret put AERODATABOX_API_KEY   # flights: a free key, see backend/README.md
npx wrangler secret put TRANSITOUS_CONTACT    # trains: your email address or website
```

## Learn more

[GLOSSARY.md](GLOSSARY.md) for the words, [frontend/DESIGN.md](frontend/DESIGN.md) for the screens,
[Agents.md](Agents.md) for the rules of this repository.

## Thanks

Trains: [Transitous](https://transitous.org) and [its sources](https://transitous.org/sources/). Volunteers run it: [donate](https://transitous.org/donate/) if you use it.
Icons: [Lucide](https://lucide.dev). Maps: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, drawn with [Leaflet](https://leafletjs.com).
Airports: [OurAirports](https://ourairports.com/data/).

Licensed under the [GNU GPL v3](LICENSE). The licences of Leaflet and Lucide are in
[frontend/vendor/LICENSES.md](frontend/vendor/LICENSES.md).
