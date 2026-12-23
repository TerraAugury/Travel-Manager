// The trains of a Trip, and what the search knows about trains and stations.
import { request } from "./request.js";

const trainPath = (tripId, id) => `/trips/${tripId}/trains/${id}`;

export async function listTrains(token, tripId) {
  try {
    return (await request(`/trips/${tripId}/trains`, {}, token))?.items || [];
  } catch (error) {
    if (error.unknownRoute) return []; // or the whole app would look offline until the server is updated
    throw error;
  }
}
// All of them are saved, or none.
export async function createTrains(token, tripId, trains) { return request(`/trips/${tripId}/trains`, { method: "POST", body: JSON.stringify({ trains }) }, token); }
export async function updateTrain(token, tripId, id, body) { return request(trainPath(tripId, id), { method: "PATCH", body: JSON.stringify(body) }, token); }
export async function deleteTrain(token, tripId, id) { return request(trainPath(tripId, id), { method: "DELETE" }, token); }

// { live, liveAt }
export async function refreshTrain(token, tripId, id) { return request(`${trainPath(tripId, id)}/live`, { method: "POST" }, token); }
export async function findStations(token, text) { return (await request(`/trains/stations?${new URLSearchParams({ q: text })}`, {}, token))?.items || []; }
export async function stationAt(token, latitude, longitude) { return (await request(`/trains/stations?${new URLSearchParams({ at: `${latitude},${longitude}` })}`, {}, token))?.items?.[0] || null; }
// query: { from: "lat,lon", to, date, time, tz, cursor }. Gives { journeys, later }.
export async function searchTrains(token, query) { return request(`/trains/search?${new URLSearchParams(query)}`, {}, token); }
