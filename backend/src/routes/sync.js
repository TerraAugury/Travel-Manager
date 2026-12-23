import { withUser } from "../auth/requestUser.js";
import { sendError } from "../http/responses.js";

function normalizeTripsBody(body) {
  if (Array.isArray(body)) return { value: body };
  if (Array.isArray(body?.items)) return { value: body.items };
  if (Array.isArray(body?.trips)) return { value: body.trips };
  return { error: "Body must be an array of trips or an object with items/trips." };
}

export function registerSyncRoutes(app, deps) {
  const { legacyTripsExportService, legacyTripsImportService } = deps;

  app.get("/api/sync/trips", withUser(deps, async (c, user) => {
    const trips = await legacyTripsExportService.exportAccessible(user.id);
    return c.json(trips);
  }));

  app.put("/api/sync/trips", withUser(deps, async (c, user) => {
    const parsed = normalizeTripsBody(await c.req.json());
    if (parsed.error) return sendError(c, 400, parsed.error);
    if (!parsed.value.length) return sendError(c, 400, "This file contains no trips. Your trips were not changed.");

    let result = null;
    try {
      result = await legacyTripsImportService.replaceForOwner(user.id, parsed.value);
    } catch (error) {
      if (error?.status === 400) return sendError(c, 400, error.message);
      throw error;
    }
    const trips = await legacyTripsExportService.exportAccessible(user.id);
    return c.json({ importedTrips: result.importedTrips, items: trips });
  }));
}
