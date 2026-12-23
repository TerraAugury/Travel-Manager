// How many flight lookups the data source still allows, for Settings.
import { loadTodayLiveCache } from "./insightsModules/todayLiveCache.js";
import { getFlightProvider, getState } from "./state.js";

const NAMES = { aerodatabox: "AeroDataBox", flightera: "Flightera" };
// AeroDataBox also counts units: 600 for the plan in use, and 2 for each lookup.
const AERODATABOX_LOOKUPS = 300;

// What a lookup's answer says about it, or null.
export function quotaFrom(lookup, provider) {
  const [remaining, limit] = [lookup?.rateLimitRequestsRemaining, lookup?.rateLimitRequestsLimit].map((value) => Number.parseInt(value, 10));
  if (Number.isNaN(remaining) || Number.isNaN(limit)) return null;
  const lookupsLeft = provider === "aerodatabox" ? Math.min(remaining, AERODATABOX_LOOKUPS - (limit - remaining)) : remaining;
  return { provider, lookupsLeft: Math.max(0, lookupsLeft) };
}

export function showLookupQuota() {
  const element = document.getElementById("lookup-quota");
  if (!element) return;
  const provider = getFlightProvider();
  const quota = loadTodayLiveCache(getState().user?.id)?.latestQuota;
  element.textContent = quota?.provider === provider
    ? `${NAMES[provider]} allows about ${quota.lookupsLeft} more lookup${quota.lookupsLeft === 1 ? "" : "s"} until its limit resets. Refreshing a flight's status counts as one.`
    : `Refresh a flight's status on Today to see how many lookups ${NAMES[provider]} still allows.`;
}
