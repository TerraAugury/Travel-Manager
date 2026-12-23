import crypto from "node:crypto";
import { isDay, toPassengerNames } from "../http/validation.js";
import { isLocalTime } from "./localTime.js";
import { FLIGHT, HOTEL, TRAIN, createStatements } from "../repositories/tripRecordWrites.js";
import { recordToTrain } from "./trainExport.js";

function normText(value, maxLen = 255) {
  const text = String(value || "").trim();
  return text.slice(0, maxLen);
}

function normalizePassengerNames(input) {
  return toPassengerNames(Array.isArray(input) ? input.map((name) => normText(name, 120)) : []).value;
}

function normalizeIso(input) {
  const d = new Date(String(input || "").trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// Like the flight form: without a UTC time, the airport's clock is stored as if it were UTC.
function wallClockAsUtc(local) {
  return local ? `${local}:00.000Z` : null;
}

function normalizeLocalDateTime(input, fallbackDate = null) {
  const raw = String(input || "").trim();
  const match = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/.exec(raw);
  if (match && isLocalTime(`${match[1]}T${match[2]}`)) return `${match[1]}T${match[2]}`;
  if (fallbackDate && isDay(fallbackDate)) return `${fallbackDate}T00:00`;
  return null;
}

function normalizeTimeZone(input) {
  const raw = String(input || "").trim();
  if (!raw || raw.length > 120 || !/^[A-Za-z0-9_+\-./]+$/.test(raw)) return null;
  return raw;
}

function normalizePaxCount(value) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

// A train that cannot be read refuses the import: the User would not notice that it is missing.
function readTrains(trip, tripName) {
  if (trip?.trains != null && !Array.isArray(trip.trains)) throw { status: 400, message: `The trains of the trip ${tripName} cannot be imported.` };
  return (trip?.trains || []).map((record) => {
    const { value, error } = recordToTrain(record);
    if (error) throw { status: 400, message: `The train ${normText(record?.trainNumber, 40) || "without a number"} in the trip ${tripName} cannot be imported: ${error}` };
    return value;
  });
}

export function buildLegacyTripsImportService({ pool }) {
  async function replaceForOwner(ownerUserId, payloadTrips) {
    const trips = Array.isArray(payloadTrips) ? payloadTrips : [];
    // Sent as one batch, so one transaction: if anything fails, or the import is
    // too large for D1, the Owner keeps the old Trips.
    const statements = [{ sql: "DELETE FROM trips WHERE owner_user_id = $1", params: [ownerUserId] }];

    for (const trip of trips) {
      const tripName = normText(trip?.name || "Imported trip", 120) || "Imported trip";
      const tripId = crypto.randomUUID();
      statements.push({
        sql: "INSERT INTO trips (id, owner_user_id, name) VALUES ($1, $2, $3)",
        params: [tripId, ownerUserId, tripName]
      });

      for (const rec of Array.isArray(trip?.records) ? trip.records : []) {
        const route = rec?.route || {};
        const dep = route?.departure || {};
        const arr = route?.arrival || {};
        const depScheduledRaw = dep?.scheduledLocal || dep?.scheduled_local || dep?.scheduled || null;
        const arrScheduledRaw = arr?.scheduledLocal || arr?.scheduled_local || arr?.scheduled || null;
        const depLocal = normalizeLocalDateTime(
          dep?.scheduledLocal || dep?.scheduled_local || rec?.departureScheduledLocal || rec?.departure_scheduled_local || dep?.scheduled,
          rec?.flightDate
        );
        const arrLocal = normalizeLocalDateTime(
          arr?.scheduledLocal || arr?.scheduled_local || rec?.arrivalScheduledLocal || rec?.arrival_scheduled_local || arr?.scheduled
        );
        const depTz = normalizeTimeZone(dep?.timezone || dep?.timeZone || dep?.tz || rec?.departureTimezone || rec?.departure_timezone);
        const arrTz = normalizeTimeZone(arr?.timezone || arr?.timeZone || arr?.tz || rec?.arrivalTimezone || rec?.arrival_timezone);

        statements.push(...createStatements(FLIGHT, {
          tripId,
          userId: ownerUserId,
          flightNumber: normText(route?.flightNumber, 24),
          airline: normText(route?.airline, 120) || null,
          pnr: normText(rec?.pnr, 24) || null,
          departureAirportName: normText(dep?.airport, 180) || null,
          departureAirportCode: normText(dep?.iata, 8) || null,
          departureScheduled: normalizeIso(dep?.scheduled) || wallClockAsUtc(depLocal),
          departureScheduledLocal: depLocal || normalizeLocalDateTime(depScheduledRaw, rec?.flightDate),
          departureTimezone: depTz,
          arrivalAirportName: normText(arr?.airport, 180) || null,
          arrivalAirportCode: normText(arr?.iata, 8) || null,
          arrivalScheduled: normalizeIso(arr?.scheduled) || wallClockAsUtc(arrLocal),
          arrivalScheduledLocal: arrLocal || normalizeLocalDateTime(arrScheduledRaw),
          arrivalTimezone: arrTz,
          passengerNames: normalizePassengerNames(rec?.paxNames)
        }));
      }

      for (const train of readTrains(trip, tripName)) statements.push(...createStatements(TRAIN, { ...train, tripId, userId: ownerUserId }));

      for (const hotel of Array.isArray(trip?.hotels) ? trip.hotels : []) {
        const checkInDate = isDay(String(hotel?.checkInDate || ""))
          ? String(hotel.checkInDate) : "1970-01-01";
        const checkOutDate = isDay(String(hotel?.checkOutDate || ""))
          ? String(hotel.checkOutDate) : checkInDate;

        statements.push(...createStatements(HOTEL, {
          tripId,
          userId: ownerUserId,
          hotelName: normText(hotel?.hotelName || "Hotel", 180) || "Hotel",
          confirmationId: normText(hotel?.confirmationId || hotel?.id, 64) || null,
          checkInDate,
          checkOutDate,
          paxCount: normalizePaxCount(hotel?.paxCount),
          paymentType: hotel?.paymentType === "pay_at_hotel" ? "pay_at_hotel" : "prepaid",
          passengerNames: normalizePassengerNames(hotel?.paxNames)
        }));
      }
    }

    await pool.batch(statements);
    return { importedTrips: trips.length };
  }

  return {
    replaceForOwner
  };
}
