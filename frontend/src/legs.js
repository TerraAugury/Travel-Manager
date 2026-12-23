// The flights and trains of the exported Trips, in the order they leave.
import { compareFlights, flightsFromTrips } from "./flight.js";
import { toTrain } from "./train.js";

export function legsFromTrips(trips, passenger = "") {
  const trains = (Array.isArray(trips) ? trips : [])
    .flatMap((trip) => (Array.isArray(trip?.trains) ? trip.trains : []).map((record) => toTrain(record, trip.id)))
    .filter((train) => train.day && (!passenger || train.passengers.includes(passenger)));
  return [...flightsFromTrips(trips, passenger), ...trains].sort(compareFlights);
}
