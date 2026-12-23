import * as api from "./api.js";
import { getOfflineData, setOfflineData } from "./offlineCache.js";
import { setPeople } from "./people.js";
import { getShowPastTrips, getState, isPastTrip, setShowPastTrips } from "./state.js";

function getElements() {
  const ids = ["upcoming-passenger", "upcoming-list", "upcoming-empty", "today-empty", "today-flights", "trip-stats-container", "trip-pax-container", "trip-details-empty"];
  return ids.reduce((acc, id) => ({ ...acc, [id]: document.getElementById(id) }), {});
}
export function createInsightsController() {
  const noop = () => {};
  const state = {
    els: null,
    legacyTrips: [],
    upcomingState: { passenger: "" },
    days: { render: noop, reset: noop },
    map: { render: noop, reset: noop },
    renderUpcomingScreen: noop,
    renderTodayScreen: noop,
    renderAllTripsDetails: noop,
    upcomingActions: {},
    modulesReady: false,
    modulesPromise: null
  };
  async function importScriptModule(path) {
    try {
      const response = await fetch(path, { cache: "no-store" });
      const contentType = String(response.headers.get("content-type") || "").toLowerCase();
      if (!response.ok || !contentType.includes("javascript")) return null;
      return import(path);
    } catch {
      return null;
    }
  }
  function ensureModules() {
    if (state.modulesReady) return Promise.resolve();
    if (state.modulesPromise) return state.modulesPromise;
    state.modulesPromise = (async () => {
      const [daycountMod, mapMod, upcomingMod, todayMod, tripStatsMod] = await Promise.all([
        importScriptModule("/src/insightsModules/daycountScreen.js"),
        importScriptModule("/src/insightsModules/mapScreen.js"),
        importScriptModule("/src/insightsModules/upcomingScreen.js"),
        importScriptModule("/src/insightsModules/todayScreen.js"),
        importScriptModule("/src/insightsModules/tripStats.js")
      ]);
      if (daycountMod) state.days = daycountMod.createDaycountScreen();
      if (mapMod) state.map = mapMod.createMapScreen();
      if (typeof upcomingMod?.renderUpcomingScreen === "function") {
        state.renderUpcomingScreen = upcomingMod.renderUpcomingScreen;
      }
      if (typeof todayMod?.renderTodayScreen === "function") state.renderTodayScreen = todayMod.renderTodayScreen;
      if (typeof tripStatsMod?.renderAllTripsDetails === "function") {
        state.renderAllTripsDetails = tripStatsMod.renderAllTripsDetails;
      }
      state.modulesReady = true;
    })();
    return state.modulesPromise;
  }
  function render() {
    if (!state.els?.["upcoming-list"]) return;
    state.renderUpcomingScreen({ trips: state.legacyTrips, upcomingState: state.upcomingState, els: state.els, actions: state.upcomingActions });
    state.days.render(state.legacyTrips);
    state.renderAllTripsDetails(state.legacyTrips, state.els["trip-stats-container"], state.els["trip-pax-container"], state.els["trip-details-empty"]);
    state.map.render(state.legacyTrips);
    if (getState().user && document.getElementById("screen-today")?.classList.contains("active-screen")) {
      void state.renderTodayScreen({ els: state.els, token: getState().token, api, trips: state.legacyTrips, userId: getState().user.id, isCurrent: (id) => getState().user?.id === id });
    }
  }
  function bind(actions = {}) {
    state.els = getElements();
    const edit = (action) => async (tripId, id) => {
      if (!tripId || !id) return;
      // A hidden past Trip cannot be selected, and saving needs it selected: show past trips.
      if (!getShowPastTrips() && isPastTrip(getState().trips.find((trip) => trip.id === tripId))) {
        setShowPastTrips(true);
        render();
      }
      if (getState().selectedTripId !== tripId) await actions.onSelectTrip?.(tripId);
      // Not selected: the Trip is gone, or another one was chosen while this one loaded.
      if (getState().selectedTripId === tripId) actions[action]?.(id);
    };
    const remove = (action) => async (tripId, id) => {
      if (tripId && id) await actions[action]?.(id, tripId);
    };
    state.upcomingActions = {
      onEditFlight: edit("onEditFlight"), onDeleteFlight: remove("onDeleteFlight"),
      onEditTrain: edit("onEditTrain"), onDeleteTrain: remove("onDeleteTrain")
    };
    const upcomingSelect = state.els["upcoming-passenger"];

    upcomingSelect?.addEventListener("change", () => {
      state.upcomingState.passenger = upcomingSelect.value || "";
      render();
    });
    document.addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest(".tab-btn") : null;
      if (btn?.getAttribute("data-screen") === "today") setTimeout(render, 0);
    });
    void ensureModules().then(render);
  }
  async function refresh(token, { stored = false } = {}) {
    const { user } = getState();
    await ensureModules();
    let exported = null;
    try {
      if (!stored) exported = await api.exportLegacyTrips(token);
      if (exported) await setOfflineData("legacyTrips", exported, user?.id);
    } catch { /* show the stored copy */ }
    exported ||= await getOfflineData("legacyTrips");
    if (getState().user !== user) return; // signed out meanwhile
    state.legacyTrips = Array.isArray(exported) ? exported : [];
    setPeople(state.legacyTrips);
    render();
  }
  function reset() {
    for (const id of ["today-flights", "today-empty"]) if (state.els?.[id]) state.els[id].innerHTML = "";
    state.legacyTrips = [];
    setPeople([]);
    state.days.reset();
    state.upcomingState = { passenger: "" };
    state.map.reset();
    render();
  }
  return { bind, refresh, render, reset };
}
