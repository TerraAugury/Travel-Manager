// Answers of Transitous, cut down to the fields the app reads. Built from real answers of 22 December 2026.
export const PLACES = {
  hamburg: { name: "Hamburg Hbf", lat: 53.552734, lon: 10.006908, tz: "Europe/Berlin" },
  suedkreuz: { name: "S Südkreuz Bhf (Berlin)", lat: 52.475048, lon: 13.365, tz: "Europe/Berlin" },
  muenchen: { name: "München Hbf", lat: 48.1405, lon: 11.5583, tz: "Europe/Berlin" },
  zuerich: { name: "Zürich HB", lat: 47.3779, lon: 8.5403, tz: "Europe/Zurich" },
  chiasso: { name: "Chiasso", lat: 45.8322, lon: 9.0312, tz: "Europe/Zurich" },
  chiassoFs: { name: "CHIASSO", lat: 45.8325, lon: 9.0309, tz: "Europe/Rome" },
  milano: { name: "MILANO CENTRALE", lat: 45.4857, lon: 9.2039, tz: "Europe/Rome" },
  paris: { name: "Paris-Gare-de-Lyon", lat: 48.8449, lon: 2.3735, tz: "Europe/Paris" },
  lyon: { name: "Lyon-Part-Dieu", lat: 45.7605, lon: 4.8597, tz: "Europe/Paris" },
  marseille: { name: "Marseille Saint-Charles", lat: 43.302666, lon: 5.3805, tz: "Europe/Paris" },
  london: { name: "St-Pancras-International", lat: 51.5319, lon: -0.1264, tz: "Europe/London" },
  lilleEurope: { name: "Lille Europe", lat: 50.6392, lon: 3.0755, tz: "Europe/Paris" }
};

export const walk = { mode: "WALK", from: PLACES.hamburg, to: PLACES.hamburg };

export function leg(displayName, from, departs, to, arrives, more = {}) {
  return {
    mode: "HIGHSPEED_RAIL", displayName, tripShortName: displayName, agencyName: "DB Fernverkehr AG", tripId: `id-${displayName}-${departs}`,
    from: { ...PLACES[from] }, to: { ...PLACES[to] }, scheduledStartTime: departs, scheduledEndTime: arrives, ...more
  };
}
const plan = (...itineraries) => ({ itineraries: itineraries.map((legs) => ({ legs: [walk, ...legs, walk] })), nextPageCursor: "LATER|1" });

export const direct = plan([leg("ICE 585", "hamburg", "2027-02-17T08:01:00Z", "muenchen", "2027-02-17T13:41:00Z")]);
export const change = plan([
  leg("ICE 175", "hamburg", "2027-02-17T08:34:00Z", "suedkreuz", "2027-02-17T10:35:00Z"),
  walk,
  leg("ICE 1507", "suedkreuz", "2027-02-17T10:43:00Z", "muenchen", "2027-02-17T14:31:00Z")
]);
export const split = plan([
  leg("EC 17", "zuerich", "2027-02-17T08:33:00Z", "chiasso", "2027-02-17T10:55:00Z", { tripShortName: "17", agencyName: "Schweizerische Bundesbahnen SBB" }),
  leg("EC 17", "chiassoFs", "2027-02-17T11:02:00Z", "milano", "2027-02-17T11:51:00Z", { tripShortName: "17", agencyName: "TRENITALIA" })
]);
const tgv = (tripId) => [leg("TGV INOUI 6109", "paris", "2027-02-17T09:38:00Z", "marseille", "2027-02-17T12:56:00Z", { tripShortName: "6109", tripId })];
export const duplicate = plan(tgv("a"), tgv("b"));
// Trenitalia in France: no number at all.
export const noNumberTwice = plan([
  leg("FR", "paris", "2027-02-17T09:08:00Z", "lyon", "2027-02-17T11:10:00Z", { tripShortName: "" }),
  leg("FR", "lyon", "2027-02-17T11:30:00Z", "marseille", "2027-02-17T13:10:00Z", { tripShortName: "" })
]);
