// Between UTC and the clock of a place. Local times are text such as "2027-02-18T09:00".

function wallMs(instant, timeZone) {
  const text = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "medium" }).format(instant);
  return Date.parse(`${text.replace(" ", "T")}Z`);
}

export function utcToLocal(iso, timeZone) {
  return new Date(wallMs(new Date(iso), timeZone)).toISOString().slice(0, 16);
}

export function localToUtc(local, timeZone) {
  const wall = Date.parse(`${local}Z`);
  const offsetAt = (instant) => wallMs(instant, timeZone) - instant;
  // Second pass: the offset at the first guess is right except around a clock change.
  return new Date(wall - offsetAt(wall - offsetAt(wall))).toISOString();
}

// "2027-02-18T09:00", with a day and a time that exist.
export function isLocalTime(text) {
  const moment = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text) ? new Date(`${text}Z`) : new Date(NaN);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().startsWith(text);
}

export function isTimeZone(value) {
  try {
    return Boolean(value && new Intl.DateTimeFormat("en", { timeZone: value }));
  } catch {
    return false;
  }
}
