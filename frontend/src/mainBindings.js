import { bindFlightAirportAutocomplete } from "./flightAirportAutocomplete.js";
import { bindFlightLookup } from "./flightLookup.js";
import { bindPassengerPickers } from "./passengerPicker.js";
import { bindDateDefaults } from "./dateDefaults.js";
import { moveFlightDay } from "./forms.js";
import { bindHotelNameAutocomplete } from "./hotelNameAutocomplete.js";
import { bindTrainForm } from "./trainForm.js";
import { bindTrainSearch } from "./trainSearch.js";

export function bindMainForms(actions, deps) {
  const { api, getState, getFlightProvider } = deps;
  document.getElementById("login-form").addEventListener("submit", actions.onLogin);
  document.getElementById("logout-btn").addEventListener("click", actions.onLogout);
  document.getElementById("trip-form").addEventListener("submit", actions.onCreateTrip);
  document.getElementById("trip-edit-form").addEventListener("submit", actions.onUpdateTrip);
  document.getElementById("merge-form").addEventListener("submit", actions.onMergeTrip);
  document.getElementById("flight-form").addEventListener("submit", actions.onUpsertFlight);
  document.getElementById("train-form").addEventListener("submit", actions.onUpsertTrain);
  document.getElementById("hotel-form").addEventListener("submit", actions.onUpsertHotel);
  document.getElementById("flight-lookup-date").addEventListener("change", moveFlightDay);
  bindDateDefaults();
  document.getElementById("hotel-form").addEventListener("reset", () => { document.getElementById("hotel-checkout").min = ""; });
  document.getElementById("trip-select").addEventListener("change", actions.onSelectTripChange);
  document.getElementById("export-btn").addEventListener("click", actions.onExport);
  document.getElementById("import-file").addEventListener("change", actions.onImport);
  bindPassengerPickers();
  bindFlightAirportAutocomplete();
  bindHotelNameAutocomplete({ getToken: () => getState().token });
  bindTrainForm({ findStations: (text) => api.findStations(getState().token, text) });
  bindTrainSearch({
    searchTrains: (query) => api.searchTrains(getState().token, query),
    stationAt: (latitude, longitude) => api.stationAt(getState().token, latitude, longitude)
  });
  bindFlightLookup({
    lookupFn: (fn, date) => api.lookupFlight(getState().token, fn, getFlightProvider(), date),
    lookupSavedRouteFn: (fn) => api.lookupSavedFlightRoute(getState().token, fn)
  });
}
