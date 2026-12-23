import { withUser } from "../auth/requestUser.js";
import { isUuid } from "../http/validation.js";
import { sendError } from "../http/responses.js";

const MOST_AT_ONCE = 8;

// List, create, update and delete for the records of a Trip. `kind` is "flight", "train" or "hotel".
// several: the field of a POST that lists the records to add, for a kind that is added several at a time.
export function registerTripRecordRoutes(app, deps, { kind, repository, parseBody, several }) {
  const label = kind[0].toUpperCase() + kind.slice(1);

  // Runs the handler with the checked Trip id, and record id if the path has one.
  const withIds = (handler) => withUser(deps, async (c, user) => {
    const tripId = c.req.param("tripId");
    const id = c.req.param("recordId");
    if (id === undefined && !isUuid(tripId)) return sendError(c, 400, "Invalid tripId.");
    if (id !== undefined && (!isUuid(tripId) || !isUuid(id))) return sendError(c, 400, `Invalid tripId or ${kind}Id.`);
    return handler(c, { tripId, userId: user.id, ...(id && { id }) });
  });
  const withBody = (handler) => withIds(async (c, ids) => {
    const parsed = parseBody(await c.req.json());
    if (parsed.error) return sendError(c, 400, parsed.error);
    return handler(c, { ...ids, ...parsed.value });
  });

  for (const base of ["", "/api"]) {
    const list = `${base}/trips/:tripId/${kind}s`;

    app.get(list, withIds(async (c, ids) => {
      const trip = await deps.tripsRepository.getById(ids.tripId, ids.userId);
      if (!trip) return sendError(c, 404, "Trip not found.");
      return c.json({ items: await repository.listByTrip(ids) });
    }));

    if (several) app.post(list, withIds(async (c, ids) => {
      const bodies = (await c.req.json())?.[several];
      if (!Array.isArray(bodies) || !bodies.length || bodies.length > MOST_AT_ONCE) return sendError(c, 400, `${several} must be a list of 1 to ${MOST_AT_ONCE}.`);
      const parsed = bodies.map(parseBody);
      const refused = parsed.find(({ error }) => error);
      if (refused) return sendError(c, 400, refused.error);
      const items = await repository.createAll({ ...ids, records: parsed.map(({ value }) => value) });
      return items ? c.json({ items }, 201) : sendError(c, 404, "Trip not found.");
    }));
    else app.post(list, withBody(async (c, input) => {
      const created = await repository.create(input);
      return created ? c.json(created, 201) : sendError(c, 404, "Trip not found.");
    }));

    app.patch(`${list}/:recordId`, withBody(async (c, input) => {
      const updated = await repository.update(input);
      return updated ? c.json(updated) : sendError(c, 404, `${label} not found.`);
    }));

    app.delete(`${list}/:recordId`, withIds(async (c, ids) => {
      const removed = await repository.remove(ids);
      return removed ? new Response(null, { status: 204 }) : sendError(c, 404, `${label} not found.`);
    }));
  }
}
