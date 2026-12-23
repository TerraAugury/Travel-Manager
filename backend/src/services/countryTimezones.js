// The timezone of the railways of a country, for a station that was typed by hand.
// Only countries where all trains run on one clock.
const TIMEZONES = {
  AT: "Europe/Vienna", BE: "Europe/Brussels", BG: "Europe/Sofia", CH: "Europe/Zurich", CZ: "Europe/Prague", DE: "Europe/Berlin",
  DK: "Europe/Copenhagen", EE: "Europe/Tallinn", ES: "Europe/Madrid", FI: "Europe/Helsinki", FR: "Europe/Paris", GB: "Europe/London",
  GR: "Europe/Athens", HR: "Europe/Zagreb", HU: "Europe/Budapest", IE: "Europe/Dublin", IT: "Europe/Rome", LT: "Europe/Vilnius",
  LU: "Europe/Luxembourg", LV: "Europe/Riga", NL: "Europe/Amsterdam", NO: "Europe/Oslo", PL: "Europe/Warsaw", PT: "Europe/Lisbon",
  RO: "Europe/Bucharest", SE: "Europe/Stockholm", SI: "Europe/Ljubljana", SK: "Europe/Bratislava", TR: "Europe/Istanbul",
  MA: "Africa/Casablanca", JP: "Asia/Tokyo", KR: "Asia/Seoul"
};

export const timezoneOfCountry = (code) => TIMEZONES[code] || null;
