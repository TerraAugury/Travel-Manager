import { Hono } from "hono";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerTripRoutes } from "./routes/trips.js";
import { registerFlightRoutes } from "./routes/flights.js";
import { registerFlightsTodayRoutes } from "./routes/flightsToday.js";
import { registerTrainRoutes } from "./routes/trains.js";
import { registerTrainLookupRoutes } from "./routes/trainLookup.js";
import { registerHotelRoutes } from "./routes/hotels.js";
import { registerPassengerRoutes } from "./routes/passengers.js";
import { registerTripShareRoutes } from "./routes/tripShares.js";
import { registerSyncRoutes } from "./routes/sync.js";
import { registerAdminUsersRoutes } from "./routes/adminUsers.js";
import { buildUsersRepository } from "./repositories/usersRepository.js";
import { buildSessionsRepository } from "./repositories/sessionsRepository.js";
import { buildTripsRepository } from "./repositories/tripsRepository.js";
import { buildTripMerge } from "./repositories/tripMerge.js";
import { buildTripSharesRepository } from "./repositories/tripSharesRepository.js";
import { buildFlightsRepository } from "./repositories/flightsRepository.js";
import { buildTrainsRepository } from "./repositories/trainsRepository.js";
import { buildHotelsRepository } from "./repositories/hotelsRepository.js";
import { buildPassengersRepository } from "./repositories/passengersRepository.js";
import { buildLegacyTripsExportService } from "./services/legacyTripsExport.js";
import { buildLegacyTripsImportService } from "./services/legacyTripsImport.js";
import { buildTransitous } from "./services/transitous.js";
import { buildDb } from "./db.js";

export function buildApp({ db: d1, env, fetchFn }) {
  const app = new Hono();
  const db = buildDb(d1);
  const allowDevHeaderAuth = env?.DEV_AUTH_X_USER_ID_FALLBACK === "true";
  const tripSharesRepository = buildTripSharesRepository({ pool: db.pool });
  const tripsRepository = buildTripsRepository({ pool: db.pool });
  const repositories = {
    pool: db.pool,
    allowDevHeaderAuth,
    usersRepository: buildUsersRepository({ pool: db.pool }),
    sessionsRepository: buildSessionsRepository({ pool: db.pool }),
    tripsRepository,
    mergeTrips: buildTripMerge({ pool: db.pool, tripsRepository }),
    tripSharesRepository,
    flightsRepository: buildFlightsRepository({ pool: db.pool, tripSharesRepository }),
    trainsRepository: buildTrainsRepository({ pool: db.pool, tripSharesRepository }),
    hotelsRepository: buildHotelsRepository({ pool: db.pool, tripSharesRepository }),
    passengersRepository: buildPassengersRepository({ pool: db.pool })
  };
  const services = {
    legacyTripsExportService: buildLegacyTripsExportService(repositories),
    legacyTripsImportService: buildLegacyTripsImportService({ pool: db.pool })
  };
  // Off without a contact: the rules of Transitous ask for one.
  const transitous = env?.TRANSITOUS_CONTACT ? buildTransitous({ contact: env.TRANSITOUS_CONTACT, fetchFn }) : null;
  const context = { ...repositories, ...services, transitous, d1 };

  app.get("/", (c) =>
    c.json({
      service: "travel-manager-backend",
      docs: "Use /health, /health/db, and /trips endpoints.",
      auth: "Use /auth/login then send Authorization: Bearer <token>."
    })
  );

  // Cloudflare puts its own page in place of a 502, so the app would not learn the reason. A 503 passes.
  app.use(async (c, next) => {
    await next();
    c.res.headers.set("Cache-Control", "no-store"); // Trips are nobody else's business
    if (c.res.status === 502) c.res = new Response(c.res.body, { status: 503, headers: c.res.headers });
  });

  registerHealthRoutes(app, { db });
  registerAuthRoutes(app, context);
  registerTripShareRoutes(app, context);
  registerTripRoutes(app, context);
  registerFlightRoutes(app, context);
  registerFlightsTodayRoutes(app, context);
  registerTrainLookupRoutes(app, context);
  registerTrainRoutes(app, context);
  registerHotelRoutes(app, context);
  registerPassengerRoutes(app, context);
  registerSyncRoutes(app, context);
  registerAdminUsersRoutes(app, context);

  app.onError((err, c) => {
    // Not logged: the message quotes the body, which may hold a password.
    if (err instanceof SyntaxError) return c.json({ error: "The request is not valid JSON." }, 400);
    console.error("Unhandled error", err);
    return c.json({ error: "Internal server error" }, 500);
  });

  return app;
}
