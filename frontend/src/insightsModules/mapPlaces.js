// Where on the map a flight or train starts and ends.
import { getMapNodeFromAirportCode } from "./mapGeo.js";

// An airport stands for its whole city. A station stands for itself, and never shares a line with flights,
// also when it is called like the city. Null when its location is not known.
export function placeOf(leg, side, cityIndex) {
  if (leg?.kind !== "train") return getMapNodeFromAirportCode(leg?.[`${side}Code`], cityIndex);
  const [name, lat, lon] = [leg[`${side}Name`], leg[`${side}Latitude`], leg[`${side}Longitude`]];
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  return { key: cityIndex.has(name) ? `${name} station` : name, city: name, lat, lon, airports: [] };
}

// Its two places and the key of its line, the same in both directions. Null without two different places.
export function routeOf(leg, cityIndex) {
  const [dep, arr] = [placeOf(leg, "departure", cityIndex), placeOf(leg, "arrival", cityIndex)];
  if (!dep || !arr || dep.key === arr.key) return null;
  const [aKey, bKey] = [dep.key, arr.key].sort((x, y) => x.localeCompare(y));
  return { dep, arr, aKey, bKey, routeKey: `${aKey}__${bKey}` };
}
