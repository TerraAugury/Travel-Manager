// The nights of a Trip away from home, and whether each has a hotel. People plan by it, so a night "without
// a hotel" is only claimed when the Trip shows that someone was away. When it does not say, nothing is shown.
import { compareFlights, isoDay } from "./flight.js";
import { buildCityIndexFromAirportCoords } from "./insightsModules/mapGeo.js";
import { placeOf } from "./insightsModules/mapPlaces.js";
import { distanceKm } from "./trainConnection.js";

const HOME_KM = 80; // from an airport to the station of the same city
const LONGEST_GAP = 14; // nights in a row without any hotel: longer is at home, or with friends
const LONGEST_STAY = 400; // more is a mistyped year
const SMALL_HOURS = "05:00"; // whoever leaves before this has not slept in a hotel
const cities = buildCityIndexFromAirportCoords();

const shift = (day, by) => new Date(Date.parse(day) + by * 86400000).toISOString().slice(0, 10);
function nightsBetween(from, to) {
  const number = (Date.parse(to) - Date.parse(from)) / 86400000;
  return number > 0 && number <= LONGEST_STAY ? Array.from({ length: number }, (_, i) => shift(from, i)) : [];
}

const end = (leg, side) => ({ city: placeOf(leg, side, cities)?.city || leg[`${side}Name`] || leg[`${side}Code`], place: placeOf(leg, side, cities), name: (leg[`${side}Code`] || leg[`${side}Name`] || "").toLowerCase() });
const plain = (text) => `${text || ""} `.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function isSame(a, b) {
  // "Zurich" and "Zürich HB": without a position, one name begins with the other.
  if (!a.place || !b.place) return a.name !== "" && b.name !== "" && (a.name === b.name || plain(a.city).startsWith(plain(b.city)) || plain(b.city).startsWith(plain(a.city)));
  const [from, to] = [a, b].map(({ place }) => ({ latitude: place.lat, longitude: place.lon }));
  return distanceKm(from, to) <= HOME_KM;
}

// How many nights in a row, this one among them, have no hotel.
function nightsWithoutHotel(days, at, hasHotel) {
  let [first, last] = [at, at];
  while (first > 0 && !hasHotel(days[first - 1])) first -= 1;
  while (last < days.length - 1 && !hasHotel(days[last + 1])) last += 1;
  return last - first + 1;
}

// The nights of one person. Home is where their first flight or train leaves. others: the legs without them.
function nightsOf(legs, lastDay, note, others, hasHotel) {
  const home = end(legs[0], "departure");
  const final = end(legs.at(-1), "arrival");
  // Back where they had left from before, or they joined the others on the way: that may be home too.
  const returned = legs.slice(1).some((leg) => isSame(end(leg, "departure"), final));
  const joined = others.some((leg) => (leg.arrivalDay || leg.day) <= legs[0].day && isSame(end(leg, "arrival"), home));
  const isHome = (place) => isSame(place, home) || (returned && isSame(place, final));
  legs.forEach((leg, i) => {
    const next = legs[i + 1];
    const [arrival, arrivalDay] = [end(leg, "arrival"), leg.arrivalDay || leg.day];
    for (const day of nightsBetween(leg.day, arrivalDay)) note(day, "way");
    if (!arrival.name || isHome(arrival)) return;
    if (!next && (joined || !home.place || !arrival.place)) return;
    if (next && isHome(end(next, "departure"))) return; // they were home in between; when, nobody saved
    const days = nightsBetween(arrivalDay, next ? next.day : lastDay);
    for (const [at, day] of days.entries()) {
      if (nightsWithoutHotel(days, at, hasHotel) > LONGEST_GAP) continue;
      const leavesSoon = next && day === shift(next.day, -1) && next.departureTime > "00:00" && next.departureTime < SMALL_HOURS; // 00:00: imported without a time
      const stillFlying = !leg.arrivalDay && day === leg.day;
      note(day, leavesSoon || stillFlying ? "way" : "none");
    }
  });
}

// The names in the Trip, or only `passenger`, each with their own legs. Without Passengers, a flight or train is everyone's.
function legsByPerson(legs, passenger) {
  const names = new Set(legs.flatMap(({ passengers }) => passengers));
  return [...(names.size ? names : [""])].map((name) => ({ name, theirs: legs.filter(({ passengers }) => !passengers.length || passengers.includes(name)) })).filter(({ name, theirs }) => theirs.length && (!passenger || name === passenger));
}

// [{ city, names }]: who does not end in the city where they started, by that city.
export function missingReturns(allLegs, passenger = "") {
  const missing = new Map();
  for (const { name, theirs } of legsByPerson(allLegs.filter(({ day }) => day).sort(compareFlights), passenger)) {
    const [start, last] = [end(theirs[0], "departure"), end(theirs.at(-1), "arrival")];
    if (start.name && last.name && !isSame(start, last)) missing.set(start.city, [...(missing.get(start.city) || []), ...(name ? [name] : [])]);
  }
  return [...missing].map(([city, names]) => ({ city, names }));
}

// [{ from, to, nights }], a stay per time away. nights: "hotel", "way" (in the air, on a train) or "none".
// passenger: only their time away, "" for everyone's. `allLegs` still has those of the others, who may tell where home is.
export function staysOf(allLegs, hotels, passenger = "") {
  const legs = allLegs.filter(({ day }) => day).sort(compareFlights);
  const booked = hotels.map((hotel) => [isoDay(hotel.check_in_date), isoDay(hotel.check_out_date)]).filter(([from, to]) => from && to);
  const people = legsByPerson(legs, passenger);
  const lastDay = [...people.flatMap(({ theirs }) => theirs).map((leg) => leg.arrivalDay || leg.day), ...booked.map(([, to]) => to)].sort().at(-1);
  const kinds = new Map();
  const covered = new Set(booked.flatMap(([from, to]) => nightsBetween(from, to)));
  for (const { theirs } of people) {
    nightsOf(theirs, lastDay, (day, kind) => { if (kinds.get(day) !== "none") kinds.set(day, kind); }, legs.filter((leg) => !theirs.includes(leg)), (day) => covered.has(day));
  }
  for (const day of covered) kinds.set(day, "hotel");

  const stays = [];
  for (const [day, kind] of [...kinds].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (stays.at(-1)?.to !== day) stays.push({ from: day, to: day, nights: [] });
    stays.at(-1).nights.push(kind);
    stays.at(-1).to = shift(day, 1);
  }
  return stays;
}
