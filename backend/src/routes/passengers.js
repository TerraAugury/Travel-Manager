import { withUser } from "../auth/requestUser.js";
import { isUuid } from "../http/validation.js";
import { sendError } from "../http/responses.js";

export function registerPassengerRoutes(app, deps) {
  const { tripsRepository, passengersRepository } = deps;
  for (const base of ["", "/api"]) {
    const path = (suffix) => `${base}${suffix}`;

    app.get(path("/trips/:tripId/passengers"), withUser(deps, async (c, user) => {
      const tripId = c.req.param("tripId");
      if (!isUuid(tripId)) return sendError(c, 400, "Invalid tripId.");

      const trip = await tripsRepository.getById(tripId, user.id);
      if (!trip) return sendError(c, 404, "Trip not found.");

      const items = await passengersRepository.listByTrip({
        tripId,
        ownerUserId: user.id
      });
      return c.json({ items });
    }));
  }
}
