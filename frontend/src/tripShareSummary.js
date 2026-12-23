import * as api from "./api.js";
import { esc } from "./html.js";

let cacheToken = null;
let cacheItems = null;
let inflight = null;
let activeKey = "";

export function summarizePerson(item) {
  const email = String(item?.shared_with_email || "").trim();
  const name = String(item?.shared_with_display_name || "").trim();
  if (name && email && name.toLowerCase() !== email.toLowerCase()) return `${name} (${email})`;
  return name || email || "Unknown user";
}

export function summarizeTripShares(items, tripId) {
  if (!tripId) return [];
  const visible = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const matchesTrip = item?.trip_id === tripId || item?.trip_id == null;
    if (!matchesTrip) continue;
    const key = item?.shared_with_user_id || item?.shared_with_email || item?.id;
    const next = {
      label: summarizePerson(item),
      sharedAllTrips: item?.trip_id == null
    };
    const current = visible.get(key);
    if (!current || (!current.sharedAllTrips && next.sharedAllTrips)) visible.set(key, next);
  }
  return [...visible.values()].sort((left, right) => {
    if (left.sharedAllTrips !== right.sharedAllTrips) return left.sharedAllTrips ? -1 : 1;
    return left.label.localeCompare(right.label);
  });
}

// "" when the Trip is not shared.
export function buildTripShareSummaryHtml(items, tripId) {
  const people = summarizeTripShares(items, tripId).map((item) => esc(item.label) + (item.sharedAllTrips ? " (all trips)" : ""));
  return people.length ? `Shared with ${people.join(", ")}` : "";
}

async function loadShares(token, force) {
  if (!token) return [];
  if (!force && cacheToken === token && Array.isArray(cacheItems)) return cacheItems;
  if (!force && cacheToken === token && inflight) return inflight;
  if (cacheToken !== token) cacheItems = null;
  cacheToken = token;
  inflight = api.listShares(token).then((items) => {
    const list = Array.isArray(items) ? items : [];
    if (cacheToken === token) { cacheItems = list; inflight = null; }
    return list;
  }).catch((error) => {
    if (cacheToken === token) inflight = null;
    throw error;
  });
  return inflight;
}

export async function refreshTripShareSummary(token, tripId, force = false) {
  const box = document.getElementById("trip-share-summary");
  if (!box) return;
  const show = (items) => {
    box.innerHTML = buildTripShareSummaryHtml(items, tripId);
    box.classList.toggle("hidden", !box.innerHTML);
  };
  const key = token && tripId ? `${token}:${tripId}` : "";
  activeKey = key;
  show(cacheToken === token ? cacheItems : []);
  if (!key) return;
  // Without an answer nothing is claimed; the Share dialog tells why.
  const items = await loadShares(token, force).catch(() => []);
  if (activeKey === key) show(items);
}
