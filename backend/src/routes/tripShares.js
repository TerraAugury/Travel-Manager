import { withUser } from "../auth/requestUser.js";
import { sendError } from "../http/responses.js";
import { isUuid, toEmail } from "../http/validation.js";

function parseCreateShareBody(body) {
  const email = toEmail(body?.email);
  if (email.error) return { error: email.error };

  // Said in so many words: a misspelt field must not share everything.
  if (body.tripId !== null && !isUuid(body.tripId)) return { error: "tripId must be the id of a Trip, or null for all Trips." };

  return {
    value: {
      email: email.value,
      tripId: body.tripId
    }
  };
}

function mapCreateError(err) {
  if (err?.status && err?.message) return err;
  const msg = String(err?.message || "");
  if (msg.includes("UNIQUE constraint failed")) {
    return { status: 409, message: "Share already exists." };
  }
  if (msg.includes("CHECK constraint failed")) {
    return { status: 400, message: "You cannot share trips with yourself." };
  }
  return { status: 500, message: "Internal server error." };
}

export function registerTripShareRoutes(app, deps) {
  const { tripSharesRepository } = deps;

  app.get("/api/trips/shares", withUser(deps, async (c, user) => {
    const items = await tripSharesRepository.listByOwner(user.id);
    return c.json({ items });
  }));

  app.post("/api/trips/shares", withUser(deps, async (c, user) => {
    const parsed = parseCreateShareBody(await c.req.json());
    if (parsed.error) return sendError(c, 400, parsed.error);

    try {
      const created = await tripSharesRepository.create({
        ownerUserId: user.id,
        sharedWithEmail: parsed.value.email,
        tripId: parsed.value.tripId
      });
      return c.json(created, 201);
    } catch (err) {
      const mapped = mapCreateError(err);
      return sendError(c, mapped.status, mapped.message);
    }
  }));

  app.delete("/api/trips/shares/:shareId", withUser(deps, async (c, user) => {
    const shareId = c.req.param("shareId");
    if (!isUuid(shareId)) return sendError(c, 400, "Invalid shareId.");
    const removed = await tripSharesRepository.remove(shareId, user.id);
    if (!removed) return sendError(c, 404, "Share not found.");
    return new Response(null, { status: 204 });
  }));

  app.get("/api/trips/shared-with-me", withUser(deps, async (c, user) => {
    const items = await tripSharesRepository.listBySharedWith(user.id);
    return c.json({ items });
  }));
}
