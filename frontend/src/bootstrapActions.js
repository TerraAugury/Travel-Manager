import { setLoginStatusMessage, setSessionBackupHint, signOut } from "./authSessionHint.js";
import { forgetTodayLiveCache } from "./insightsModules/todayLiveCache.js";
import { createLegacyTransferActions } from "./legacyTransferActions.js";
import { clearOfflineData, storeUser } from "./offlineCache.js";
import { createMergeActions } from "./mergeTrip.js";
import { openOverlay } from "./overlay.js";
import { createRecordActions } from "./recordActions.js";
import { once, saveForm } from "./saves.js";
import { setLoadingTripId } from "./state.js";

export function createActions(deps) {
  const {
    api,
    getState,
    runtime,
    readCreateTripBody,
    readUpdateTripBody,
    readCreateFlightBody,
    readTrainBodies,
    readCreateHotelBody,
    fillFlightForm,
    fillTrainForm,
    fillHotelForm,
    requireOnline,
    clearEventEditors,
    syncTripEditor,
    fullRefresh,
    refreshTripDetails,
    renderApp,
    insights,
    setOffline,
    setSelectedTripId,
    setToken,
    setUser,
    setTrips,
    setFlights,
    setTrains,
    setHotels,
    setPassengers
  } = deps;

  let signingOut = null;
  const flights = createRecordActions(deps, {
    kind: "flight", rows: () => getState().flights, editing: "editingFlightId", fill: fillFlightForm, read: readCreateFlightBody,
    create: api.createFlight, update: api.updateFlight, remove: api.deleteFlight
  });
  const trains = createRecordActions(deps, {
    kind: "train", rows: () => getState().trains, editing: "editingTrainId", fill: fillTrainForm, read: readTrainBodies, // several for a journey with changes
    create: api.createTrains, update: (token, tripId, id, [train]) => api.updateTrain(token, tripId, id, train), remove: api.deleteTrain
  });
  const hotels = createRecordActions(deps, {
    kind: "hotel", rows: () => getState().hotels, editing: "editingHotelId", fill: fillHotelForm, read: readCreateHotelBody,
    create: api.createHotel, update: api.updateHotel, remove: api.deleteHotel
  });

  return {
    onSelectTrip: async (tripId) => {
      const before = getState().selectedTripId;
      setSelectedTripId(tripId);
      clearEventEditors();
      const chosen = getState().selectedTripId;
      if (chosen && chosen !== before) {
        setLoadingTripId(chosen);
        for (const clear of [setFlights, setTrains, setHotels, setPassengers]) clear([]);
        renderApp();
      }
      try {
        await refreshTripDetails();
      } finally {
        if (getState().loadingTripId === chosen) setLoadingTripId(null);
      }
      renderApp();
    },
    onDeleteTrip: async (tripId) => {
      if (!requireOnline(runtime.isOffline)) return;
      await once(tripId, () => api.deleteTrip(getState().token, tripId));
      clearEventEditors();
      await fullRefresh();
      renderApp();
    },
    onLogin: async (event) => {
      event.preventDefault();
      const email = document.getElementById("login-email").value.trim();
      const password = document.getElementById("login-password").value;
      await signingOut; // its reply clears the login cookie
      const out = await once(event.target, () => api.login(email, password));
      event.target.reset();
      setToken(out.token);
      setUser(out.user);
      setSessionBackupHint(out.user.id);
      setLoginStatusMessage("");
      setOffline(false);
      await storeUser(out.user);
      await fullRefresh();
      renderApp();
    },
    onLogout: async () => {
      // This device first: the server may be slow or out of reach.
      const { token, user } = getState();
      signingOut = signOut(api, token);
      forgetTodayLiveCache(user?.id);
      setOffline(false);
      setLoginStatusMessage("");
      setToken(null);
      setUser(null);
      setTrips([]);
      setSelectedTripId(null);
      setFlights([]);
      setTrains([]);
      setHotels([]);
      setPassengers([]);
      clearEventEditors();
      syncTripEditor();
      insights.reset();
      renderApp();
      await clearOfflineData();
      await signingOut;
    },
    onCreateTrip: async (event) => {
      event.preventDefault();
      if (!requireOnline(runtime.isOffline)) return;
      const trip = await once(event.target, () => api.createTrip(getState().token, readCreateTripBody()));
      event.target.reset();
      await fullRefresh({ selectTripId: trip?.id });
      renderApp();
    },
    onRenameTrip: () => {
      runtime.renamingTripId = getState().selectedTripId; // a refresh may select another Trip
      syncTripEditor();
      openOverlay("trip-overlay");
    },
    onUpdateTrip: async (event) => {
      event.preventDefault();
      if (!requireOnline(runtime.isOffline)) return;
      const tripId = runtime.renamingTripId;
      const body = readUpdateTripBody();
      if (!body.name) throw new Error("Enter a trip name.");
      await saveForm(event.target, "trip-overlay", tripId, () => api.updateTrip(getState().token, tripId, body));
      await fullRefresh();
      renderApp();
    },
    onEditFlight: flights.onEdit,
    onDeleteFlight: flights.onDelete,
    onUpsertFlight: flights.onUpsert,
    onEditTrain: trains.onEdit,
    onDeleteTrain: trains.onDelete,
    onUpsertTrain: trains.onUpsert,
    onEditHotel: hotels.onEdit,
    onDeleteHotel: hotels.onDelete,
    onUpsertHotel: hotels.onUpsert,
    ...createMergeActions(deps),
    ...createLegacyTransferActions(deps)
  };
}
