import test from "node:test";
import assert from "node:assert/strict";
import { buildLegacyTripsExportService } from "../src/services/legacyTripsExport.js";

test("exportAccessible returns legacy JSON shape", async () => {
  const service = buildLegacyTripsExportService({
    tripsRepository: {
      async listAccessible() {
        return [{ id: "t1", name: "Trip", created_at: "2026-01-01", updated_at: "2026-01-02" }];
      }
    },
    flightsRepository: {
      async listAccessible() {
        return [{
          id: "f1",
          passenger_names: ["Alice"],
          trip_id: "t1",
          created_at: "2026-01-03",
          flight_number: "LH438",
          airline: "Lufthansa",
          pnr: "ABC123",
          departure_airport_name: "Frankfurt",
          departure_airport_code: "FRA",
          departure_scheduled: "2026-02-01T08:00:00.000Z",
          departure_scheduled_local: "2026-02-01T09:00",
          departure_timezone: "Europe/Berlin",
          arrival_airport_name: "JFK",
          arrival_airport_code: "JFK",
          arrival_scheduled: "2026-02-01T12:00:00.000Z",
          arrival_scheduled_local: "2026-02-01T07:00",
          arrival_timezone: "America/New_York"
        }];
      }
    },
    trainsRepository: { async listAccessible() { return []; } },
    hotelsRepository: {
      async listAccessible() {
        return [{
          id: "h1",
          passenger_names: ["Alice"],
          trip_id: "t1",
          created_at: "2026-01-05",
          hotel_name: "Hilton",
          check_in_date: "2026-02-01",
          check_out_date: "2026-02-04",
          pax_count: 2,
          payment_type: "prepaid",
          confirmation_id: "H-1"
        }];
      }
    }
  });

  const out = await service.exportAccessible("user-1");
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].records[0].route.departure, {
    airport: "Frankfurt",
    iata: "FRA",
    scheduled: "2026-02-01T08:00:00.000Z",
    scheduledLocal: "2026-02-01T09:00",
    timezone: "Europe/Berlin"
  });
  assert.equal(out[0].records[0].route.arrival.scheduledLocal, "2026-02-01T07:00");
  assert.equal(out[0].records[0].route.arrival.timezone, "America/New_York");
  assert.equal(out[0].records[0].paxNames[0], "Alice");
  assert.equal(out[0].hotels[0].hotelName, "Hilton");
  assert.equal(out[0].hotels[0].paxNames[0], "Alice");
});
