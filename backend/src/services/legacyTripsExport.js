import { trainToRecord } from "./trainExport.js";

function flightToLegacyRecord(flight) {
  const depDate = flight.departure_scheduled
    ? String(flight.departure_scheduled).slice(0, 10)
    : null;
  return {
    id: flight.id,
    createdAt: flight.created_at,
    flightDate: depDate,
    pnr: flight.pnr || null,
    paxNames: flight.passenger_names,
    route: {
      flightNumber: flight.flight_number || "",
      airline: flight.airline || null,
      departure: {
        airport: flight.departure_airport_name || null,
        iata: flight.departure_airport_code || null,
        scheduled: flight.departure_scheduled || null,
        scheduledLocal: flight.departure_scheduled_local || null,
        timezone: flight.departure_timezone || null
      },
      arrival: {
        airport: flight.arrival_airport_name || null,
        iata: flight.arrival_airport_code || null,
        scheduled: flight.arrival_scheduled || null,
        scheduledLocal: flight.arrival_scheduled_local || null,
        timezone: flight.arrival_timezone || null
      }
    }
  };
}

function hotelToLegacyRecord(hotel) {
  return {
    id: hotel.id,
    createdAt: hotel.created_at,
    hotelName: hotel.hotel_name || "",
    checkInDate: hotel.check_in_date || "",
    checkOutDate: hotel.check_out_date || "",
    paxCount: Number(hotel.pax_count || 1),
    paymentType: hotel.payment_type || "prepaid",
    confirmationId: hotel.confirmation_id || null,
    paxNames: hotel.passenger_names
  };
}

export function buildLegacyTripsExportService(deps) {
  const { tripsRepository, flightsRepository, trainsRepository, hotelsRepository } = deps;

  async function exportAccessible(userId) {
    const [trips, flights, trains, hotels] = await Promise.all([
      tripsRepository.listAccessible(userId),
      flightsRepository.listAccessible(userId),
      trainsRepository.listAccessible(userId),
      hotelsRepository.listAccessible(userId)
    ]);

    const flightsByTrip = new Map();
    for (const flight of flights) {
      const list = flightsByTrip.get(flight.trip_id) || [];
      list.push(flight);
      flightsByTrip.set(flight.trip_id, list);
    }

    const hotelsByTrip = new Map();
    for (const hotel of hotels) {
      const list = hotelsByTrip.get(hotel.trip_id) || [];
      list.push(hotel);
      hotelsByTrip.set(hotel.trip_id, list);
    }

    const trainsByTrip = new Map();
    for (const train of trains) {
      const list = trainsByTrip.get(train.trip_id) || [];
      list.push(train);
      trainsByTrip.set(train.trip_id, list);
    }

    return trips.map((trip) => ({
      id: trip.id,
      name: trip.name,
      createdAt: trip.created_at,
      updatedAt: trip.updated_at,
      records: (flightsByTrip.get(trip.id) || []).map(flightToLegacyRecord),
      trains: (trainsByTrip.get(trip.id) || []).map(trainToRecord),
      hotels: (hotelsByTrip.get(trip.id) || []).map(hotelToLegacyRecord)
    }));
  }

  return {
    exportAccessible
  };
}
