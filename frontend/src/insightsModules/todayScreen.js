import { flightsFromTrips, toFlight, todayDay } from "../flight.js";
import { legsFromTrips } from "../legs.js";
import { boardingPass } from "../flightCards.js";
import { esc, eventElement } from "../html.js";
import { quotaFrom } from "../lookupQuota.js";
import { boardingPasses, flightKey, keyed } from "../passes.js";
import { copyClicked, countLegs, daySection, drawRows } from "../rows.js";
import { getFlightProvider } from "../state.js";
import { liveStatus, liveTime, normalizeStatus } from "./todayFlightCard.js";
import { loadTodayLiveCache, saveTodayLiveCache } from "./todayLiveCache.js";
import { forgetTrainLive, refreshTrainLive, trainStatus, trainTime } from "./todayTrains.js";
import { nextUpdateSuffix, startTodayCountdownTicker, stopTodayCountdownTicker } from "./todayRefreshCountdown.js";

const REFRESH_WINDOW_MS = 15 * 60 * 1000;
// By flight number.
const refreshedAt = new Map();
const cachedLive = new Map(); // { status, lookup }
const failures = new Map(); // why the last refresh brought nothing
const refreshing = new Set();
let latestQuota = null;
let cacheUser = "anon";
let redraw = () => {}; // the list as it was last loaded

const keyOf = (number) => String(number || "").replace(/\s+/g, "").toUpperCase(); // as the server stores it
const say = (id, text) => { const element = document.getElementById(id); if (element) element.textContent = text; };

// Only the export has the PNR and the timezones, so only it knows the exact times.
function withExport(flight, known) {
  if (!known) return { ...flight };
  const merged = { ...flight, pnr: flight.pnr || known.pnr };
  for (const side of ["departure", "arrival"]) {
    if (!known[`${side}Exact`] || known[`${side}Local`] !== flight[`${side}Local`]) continue; // changed since
    Object.assign(merged, { [`${side}Exact`]: true, [`${side}Instant`]: known[`${side}Instant`] });
  }
  return merged;
}

function mergeFlights(apiFlights, exported) {
  // The same record comes from both sources; a cached export may lack its local times.
  const exportedById = new Map(exported.map((flight) => [flight.id, flight]));
  const apiIds = new Set(apiFlights.map((flight) => flight.id).filter(Boolean));
  return [...apiFlights, ...exported.filter(({ id }) => !apiIds.has(id))].map((flight) => withExport(flight, exportedById.get(flight.id)));
}

function setCacheUser(userId) {
  const next = String(userId || "anon").trim() || "anon";
  if (next === cacheUser) return;
  cacheUser = next;
  for (const known of [refreshedAt, cachedLive, failures, refreshing]) known.clear();
  forgetTrainLive();
  const stored = loadTodayLiveCache(cacheUser);
  for (const [key, when] of stored?.refreshedAtEntries || []) refreshedAt.set(key, when);
  for (const [key, cached] of stored?.cachedLiveEntries || []) cachedLive.set(key, cached);
  latestQuota = stored?.latestQuota || null;
}

function persist() {
  saveTodayLiveCache(cacheUser, { refreshedAtEntries: [...refreshedAt], cachedLiveEntries: [...cachedLive], latestQuota });
}

// What the server knows, also from the refreshes of other Users.
function remember(number, live) {
  const key = keyOf(number);
  if (!key || !live?.lookup || typeof live.lookup !== "object") return;
  cachedLive.set(key, { status: String(live.status || "").trim() || normalizeStatus(live.lookup), lookup: live.lookup });
  if (Number(live.refreshedAt)) refreshedAt.set(key, Number(live.refreshedAt));
}

// A flight number flies every day: its status counts only for the day it was looked up for.
function liveOf(flight) {
  const live = cachedLive.get(keyOf(flight.flightNumber));
  const day = String(live?.lookup?.departure_scheduled_local || "").slice(0, 10);
  return live && (!day || !flight.day || day === flight.day) ? live : null;
}

const waits = (key) => refreshedAt.has(key) && Date.now() - refreshedAt.get(key) < REFRESH_WINDOW_MS;
const noteOf = (key) => failures.get(key) || nextUpdateSuffix(refreshedAt.get(key), REFRESH_WINDOW_MS);

async function refreshStatus(button, { token, api }) {
  const key = keyOf(button.getAttribute("data-flight-number"));
  const date = String(button.getAttribute("data-flight-date") || "").trim();
  if (refreshing.has(key)) return;
  const user = cacheUser;
  const provider = getFlightProvider();
  if (!(waits(key) && cachedLive.has(key))) {
    failures.delete(key);
    refreshing.add(key);
    redraw();
    try {
      const lookup = await api.lookupFlight(token, key, provider, date, true);
      if (cacheUser !== user) return;
      remember(key, { lookup, refreshedAt: Date.now() });
      latestQuota = quotaFrom(lookup, provider) || latestQuota;
      persist();
    } catch (error) {
      if (cacheUser !== user) return;
      const resetAt = Number(error?.resetAt || error?.body?.resetAt);
      if (Number(error?.status) !== 429) failures.set(key, "Could not get the live status. Try again.");
      else if (resetAt) refreshedAt.set(key, resetAt - REFRESH_WINDOW_MS);
      else failures.set(key, "Next update possible soon.");
    } finally {
      refreshing.delete(key);
    }
    redraw();
  }
  say("today-news", [key, failures.has(key) ? "" : liveOf({ flightNumber: key, day: date })?.status, noteOf(key)].filter(Boolean).join(". "));
}

function todayItem(pass, day) {
  const last = pass.legs.length - 1;
  const live = (leg, side) => (leg.kind === "train" ? trainTime(leg, side) : liveTime(leg, side, liveOf(leg)?.lookup));
  // The closed pass shows only the first departure and the last arrival.
  const end = (flight, side, verb) => `<span class="live-end">${verb} ${esc(flight[`${side}Code`] || (flight.kind === "train" && flight[`${side}Name`]) || "")} <span class="flight-time">${esc(flight[`${side}Time`] || "--:--")}</span> ${live(flight, side)}</span> `;
  const below = (flight) => {
    const [i, key] = [pass.legs.indexOf(flight), keyOf(flight.flightNumber)];
    const between = (i > 0 ? end(flight, "departure", "Departs") : "") + (i < last ? end(flight, "arrival", "Arrives") : "");
    if (flight.kind === "train") return trainStatus(flight, { between });
    const date = flight.day || flight.arrivalDay || day;
    return liveStatus(flight, { ...liveOf(flight), id: `${pass.id} ${i}`, note: noteOf(key), date, refreshing: refreshing.has(key), waiting: waits(key), between });
  };
  return boardingPass(pass, { editable: false, live, below });
}

export async function renderTodayScreen({ els, token, api, trips, userId, isCurrent = () => true }) {
  const emptyEl = els?.["today-empty"];
  const flightsEl = els?.["today-flights"];
  stopTodayCountdownTicker();
  if (!emptyEl || !flightsEl) return;
  setCacheUser(userId);
  const days = [todayDay(), todayDay(1)];
  let payload = null;
  let failed = false;
  try {
    payload = await api.listFlightsToday(token);
  } catch {
    failed = true;
  }
  if (!isCurrent(userId)) return; // another User meanwhile
  const rows = payload?.flights || [];
  for (const [number, live] of Object.entries(payload?.liveStatuses || {})) remember(number, live);
  for (const row of rows) remember(row.flightNumber, { status: row.liveStatus, lookup: row.liveLookup, refreshedAt: row.liveRefreshedAt });
  const flights = mergeFlights(rows.map((row) => toFlight(row, row?.tripId)), flightsFromTrips(trips));
  const trains = legsFromTrips(trips).filter(({ kind }) => kind === "train");
  const legs = keyed([...flights, ...trains]);
  const isOn = (day) => (flight) => flight.day === day || flight.arrivalDay === day;
  const dayOf = ({ legs }) => days.find((day) => legs.some(isOn(day)));
  const passes = boardingPasses(legs).filter(dayOf);
  const shown = new Map(legs.filter((leg) => days.some((day) => isOn(day)(leg))).map((leg) => [flightKey(leg), leg]));

  say("today-summary", shown.size ? `${countLegs([...shown.values()])} today and tomorrow` : "");
  emptyEl.textContent = failed ? "Could not load the flights for today and tomorrow." : "No flights or trains leave or arrive today or tomorrow.";
  emptyEl.classList[passes.length ? "add" : "remove"]("hidden");

  redraw = () => {
    if (!isCurrent(userId)) return; // signed out: the minutes still count down
    drawRows(flightsEl, days.map((day) => {
      const items = passes.filter((pass) => dayOf(pass) === day).map((pass) => todayItem(pass, day)).join("");
      return items && daySection(day, items);
    }).join(""));
    flightsEl.querySelectorAll(".today-refresh-btn").forEach((button) => {
      button.addEventListener("click", () => void refreshStatus(button, { token, api }));
    });
  };
  // Not a redraw: that would interrupt someone reading or using the list.
  const countDown = () => flightsEl.querySelectorAll(".today-refresh-btn").forEach((button) => {
    const key = keyOf(button.getAttribute("data-flight-number"));
    button.nextElementSibling.textContent = noteOf(key);
    if (!waits(key) && !refreshing.has(key)) button.removeAttribute("aria-disabled");
  });
  flightsEl.onclick = (event) => {
    const target = eventElement(event);
    if (copyClicked(target)) return;
    const id = target?.closest("[data-refresh-train]")?.getAttribute("data-refresh-train");
    const train = id && trains.find((row) => row.id === id);
    if (train) void refreshTrainLive(train, {
      refresh: (tripId, trainId) => api.refreshTrain(token, tripId, trainId), redraw: () => redraw(), say: (text) => say("today-news", text), isCurrent: () => isCurrent(userId)
    });
  };
  redraw();
  if (passes.length) startTodayCountdownTicker(countDown);
}
