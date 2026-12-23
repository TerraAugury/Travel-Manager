import * as api from "./api.js";
import { setLoginStatusMessage } from "./authSessionHint.js";
import { fillFlightForm, fillHotelForm, fillTripEditor, readCreateFlightBody, readCreateHotelBody, readCreateTripBody, readUpdateTripBody } from "./forms.js";
import { addFormDialogs } from "./formDialogs.js";
import { fillTrainForm, readTrainBodies } from "./trainForm.js";
import { createInsightsController } from "./insights.js";
import { formatLegacyImportError, formatLegacyImportSuccess, importLegacyFromFile } from "./legacyImportFeedback.js";
import { createActions } from "./bootstrapActions.js";
import { bindMainForms } from "./mainBindings.js";
import { getOfflineData, setOfflineData } from "./offlineCache.js";
import { createOfflineRefresh } from "./offlineRefresh.js";
import { requireOnline, syncOfflineUi } from "./offlineUi.js";
import { render } from "./render.js";
import { withMessages } from "./saves.js";
import { createSession } from "./session.js";
import { getFlightProvider, getState, loadFlightProvider, loadToken, setBootstrapping, setFlights, setHotels, setPassengers, setSelectedTripId, setToken, setTrains, setTrips, setUser } from "./state.js";
import { bindUI, setOverlayEditMode, syncFlightProviderSelect } from "./ui.js";

function createRuntime() {
  return { editingFlightId: null, editingTrainId: null, editingHotelId: null, renamingTripId: null, mergingTripId: null, isOffline: false, actions: {} };
}

function syncTripEditor() {
  const selected = getState().trips.find((trip) => trip.id === getState().selectedTripId) || null;
  fillTripEditor(selected);
}

function clearEventEditors(runtime) {
  runtime.editingFlightId = null;
  runtime.editingTrainId = null;
  runtime.editingHotelId = null;
  fillFlightForm(null);
  fillTrainForm(null);
  fillHotelForm(null);
}

function createRenderApp(runtime) {
  return () => {
    render(runtime.actions);
    syncOfflineUi(runtime.isOffline);
  };
}

export async function bootstrap() {
  addFormDialogs();
  const runtime = createRuntime();
  const insights = createInsightsController();
  const renderApp = createRenderApp(runtime);
  const setOffline = (next) => {
    runtime.isOffline = Boolean(next);
    syncOfflineUi(runtime.isOffline);
  };

  loadToken();
  loadFlightProvider();
  syncFlightProviderSelect();

  let session = null;
  const { refreshTrips, refreshTripDetails } = createOfflineRefresh({
    api,
    getState,
    setTrips,
    setSelectedTripId,
    setFlights,
    setTrains,
    setHotels,
    setPassengers,
    setOfflineData,
    getOfflineData,
    setOffline,
    sessionEnded: () => session.expire()
  });

  // selectTripId: a Trip just created. It can only be selected once it is in the list.
  const fullRefresh = async ({ selectTripId = null, stored = false } = {}) => {
    if (!getState().user) return;
    await refreshTrips({ stored });
    if (!getState().user) return;
    if (selectTripId) setSelectedTripId(selectTripId);
    // Once a request goes unanswered, do not wait for the next ones too.
    await refreshTripDetails({ stored: stored || runtime.isOffline });
    if (!getState().user) return;
    if (!getState().flights.some((flight) => flight.id === runtime.editingFlightId)) runtime.editingFlightId = null;
    if (!getState().trains.some((train) => train.id === runtime.editingTrainId)) runtime.editingTrainId = null;
    if (!getState().hotels.some((hotel) => hotel.id === runtime.editingHotelId)) runtime.editingHotelId = null;
    await insights.refresh(getState().token, { stored: stored || runtime.isOffline });
  };

  const actions = withMessages(createActions({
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
    setOverlayEditMode,
    requireOnline,
    formatLegacyImportError,
    formatLegacyImportSuccess,
    importLegacyFromFile,
    clearEventEditors: () => clearEventEditors(runtime),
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
  }), () => session.expire());

  runtime.actions = actions;
  actions.onSelectTripChange = (event) => actions.onSelectTrip(event.target.value || null);

  actions.redrawInsights = insights.render;

  bindMainForms(actions, { api, getState, getFlightProvider });
  bindUI(actions);
  insights.bind(actions);
  setBootstrapping(true);
  renderApp();
  setLoginStatusMessage("");

  session = createSession({ runtime, setOffline, fullRefresh, resetScreens: insights.reset, renderApp });
  session.bindReconnect();
  await session.start();
}
