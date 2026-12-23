import { toOptionalLocalDateTime, toPassengerNames, toTrimmedString } from "../http/validation.js";
import { validatePassengerName } from "../validation.js";
import { timezoneOfCountry } from "../services/countryTimezones.js";
import { isLocalTime, isTimeZone, localToUtc } from "../services/localTime.js";

const isNumberWithin = (value, limit) => typeof value === "number" && Math.abs(value) <= limit;

function text(body, field, max, required = false) {
  const parsed = toTrimmedString(body?.[field], { field, max, required });
  if (parsed.error) throw parsed;
  return parsed.value;
}

function localTime(body, field, required) {
  const parsed = toOptionalLocalDateTime(body?.[field], { field });
  if (parsed.error) throw parsed;
  if (parsed.value && !isLocalTime(parsed.value)) throw { error: `${field} must be YYYY-MM-DDTHH:mm.` };
  if (required && !parsed.value) throw { error: `${field} is required.` };
  return parsed.value;
}

function parseSide(body, side) {
  const name = (field) => `${side}${field}`;
  const stationName = text(body, name("StationName"), 180, true);
  const country = text(body, name("Country"), 60, true).toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw { error: `${name("Country")} must be a country code of two letters.` };
  const [latitude, longitude] = [name("Latitude"), name("Longitude")].map((field) => body[field] ?? null);
  const isPlace = isNumberWithin(latitude, 90) && isNumberWithin(longitude, 180);
  if (!isPlace && (latitude !== null || longitude !== null)) throw { error: `${name("Latitude")} and ${name("Longitude")} must be a place.` };
  const timezone = text(body, name("Timezone"), 120);
  if (timezone && !isTimeZone(timezone)) throw { error: `${name("Timezone")} must be a valid timezone identifier.` };
  return {
    [name("StationName")]: stationName,
    [name("Country")]: country,
    [name("Latitude")]: latitude,
    [name("Longitude")]: longitude,
    [name("Timezone")]: timezone || timezoneOfCountry(country),
    [name("ScheduledLocal")]: localTime(body, name("ScheduledLocal"), side === "departure")
  };
}

// Only where both timezones are known: the clocks of two stations do not say which was first.
// Up to an hour too early can be right: in October one hour comes twice.
function arrivesTooEarly(train) {
  const [departs, arrives] = ["departure", "arrival"].map((side) => {
    const [local, timezone] = [train[`${side}ScheduledLocal`], train[`${side}Timezone`]];
    return local && timezone ? Date.parse(localToUtc(local, timezone)) : null;
  });
  return departs !== null && arrives !== null && arrives < departs - 60 * 60 * 1000;
}

const MAX_TRIP_IDS = 8;

export function parseTrainBody(body) {
  try {
    const value = {
      trainNumber: text(body, "trainNumber", 40, true),
      operator: text(body, "operator", 120),
      bookingReference: text(body, "bookingReference", 40),
      ...parseSide(body, "departure"),
      ...parseSide(body, "arrival"),
      providerTripIds: text(body, "providerTripIds", 800),
      passengerNames: toPassengerNames(body.passengerNames).value
    };
    // One for each part of a train that is split at a border. Each is a call to Transitous.
    if ((value.providerTripIds || "").split("\n").length > MAX_TRIP_IDS) return { error: "providerTripIds has too many ids." };
    if (arrivesTooEarly(value)) return { error: "The train arrives before it leaves. Check the date of the arrival." };
    const refused = value.passengerNames.map(validatePassengerName).find(({ valid }) => !valid);
    return refused ? { error: refused.error } : { value };
  } catch (problem) {
    if (problem?.error) return { error: problem.error };
    throw problem;
  }
}
