import { withUser } from "../auth/requestUser.js";
import {
  toOptionalDate,
  toPassengerNames,
  toPositiveInt,
  toTrimmedString
} from "../http/validation.js";
import { validatePassengerName } from "../validation.js";
import { registerTripRecordRoutes } from "./tripRecordRoutes.js";

const PAYMENT_TYPES = new Set(["prepaid", "pay_at_hotel"]);

function parseHotelBody(body) {
  const hotelName = toTrimmedString(body?.hotelName, { field: "hotelName", required: true, max: 180 });
  if (hotelName.error) return { error: hotelName.error };
  const confirmationId = toTrimmedString(body?.confirmationId, { field: "confirmationId", max: 64 });
  if (confirmationId.error) return { error: confirmationId.error };
  const checkInDate = toOptionalDate(body?.checkInDate, { field: "checkInDate" });
  if (checkInDate.error || !checkInDate.value) return { error: "checkInDate is required." };
  const checkOutDate = toOptionalDate(body?.checkOutDate, { field: "checkOutDate" });
  if (checkOutDate.error || !checkOutDate.value) return { error: "checkOutDate is required." };
  if (checkOutDate.value < checkInDate.value) {
    return { error: "checkOutDate must be greater than or equal to checkInDate." };
  }
  const paxCount = toPositiveInt(body?.paxCount, { field: "paxCount" });
  if (paxCount.error) return { error: paxCount.error };
  const paymentType = String(body?.paymentType || "").trim();
  if (!PAYMENT_TYPES.has(paymentType)) return { error: "paymentType is invalid." };
  const names = toPassengerNames(body?.passengerNames);
  const refused = names.value.map(validatePassengerName).find(({ valid }) => !valid);
  if (refused) return { error: refused.error };

  return {
    value: {
      hotelName: hotelName.value,
      confirmationId: confirmationId.value,
      checkInDate: checkInDate.value,
      checkOutDate: checkOutDate.value,
      paxCount: paxCount.value,
      paymentType,
      passengerNames: names.value
    }
  };
}

export function registerHotelRoutes(app, deps) {
  const { hotelsRepository } = deps;
  for (const base of ["", "/api"]) {
    const path = (suffix) => `${base}${suffix}`;

    app.get(path("/hotels/catalog"), withUser(deps, async (c, user) => {
      const items = await hotelsRepository.listAccessibleNames(user.id);
      return c.json({ items });
    }));
  }
  registerTripRecordRoutes(app, deps, { kind: "hotel", repository: hotelsRepository, parseBody: parseHotelBody });
}
