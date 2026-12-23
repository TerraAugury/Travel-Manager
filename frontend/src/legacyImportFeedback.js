import { confirmAction } from "./confirmDialog.js";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function normalizePassengerName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 120).toLowerCase();
}

const listOf = (items, kind) => items.flatMap((trip) => (Array.isArray(trip?.[kind]) ? trip[kind] : []));

function countImportedPassengers(items) {
  const names = ["records", "trains", "hotels"].flatMap((kind) => listOf(items, kind)).flatMap((record) => (Array.isArray(record?.paxNames) ? record.paxNames : []));
  return new Set(names.map(normalizePassengerName).filter(Boolean)).size;
}

function pluralize(count, label) {
  return `${count} ${label}${count === 1 ? "" : "s"}`;
}

export function summarizeLegacyImport(result) {
  const items = Array.isArray(result?.items) ? result.items : [];
  const rawTrips = Number(result?.importedTrips);
  const importedTrips = Number.isFinite(rawTrips) ? Math.max(0, Math.trunc(rawTrips)) : items.length;
  return {
    trips: importedTrips,
    flights: listOf(items, "records").length,
    trains: listOf(items, "trains").length,
    passengers: countImportedPassengers(items)
  };
}

export function formatLegacyImportSuccess(summary) {
  return `Import successful: ${pluralize(summary.trips, "trip")}, ${pluralize(summary.flights, "flight")}, ${summary.trains ? `${pluralize(summary.trains, "train")}, ` : ""}${pluralize(summary.passengers, "passenger")} imported.`;
}

export function formatLegacyImportError(error) {
  const detail = String(error?.message || "Unknown error.");
  return `Import failed: ${detail}`;
}

function tripsInFile(payload) {
  return [payload, payload?.items, payload?.trips].find(Array.isArray) || [];
}

// An import deletes every Trip the User owns; Trips shared with them stay.
export function confirmLegacyImport(trips, payload) {
  const owned = trips.filter((trip) => !trip.is_shared).length;
  return confirmAction({
    title: "Replace your trips?",
    message: `This file replaces your ${pluralize(owned, "trip")} with ${pluralize(tripsInFile(payload).length, "trip")}. Notes, sharing and dates you set are not in the file. This cannot be undone.`,
    confirmText: "Replace trips"
  });
}

export async function importLegacyFromFile(file, token, importLegacyTrips, confirmFn) {
  if (!file) return null;
  if (Number(file.size || 0) > MAX_IMPORT_BYTES) throw new Error("Import file too large (max 5 MB).");
  const payload = JSON.parse(await file.text());
  if (!tripsInFile(payload).length) throw new Error("This file contains no trips. Your trips were not changed.");
  if (!(await confirmFn(payload))) return null;
  const result = await importLegacyTrips(token, payload);
  return summarizeLegacyImport(result);
}
