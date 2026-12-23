// Edit, delete and save, the same for the flights, trains and hotels of a Trip.
import { once, saveForm } from "./saves.js";
import { setTripPassenger } from "./state.js";
import { isFor, shownPassenger } from "./tripFilter.js";
import { tripOfForm } from "./ui.js";

const goneMessage = (kind) => `This ${kind} could not be loaded. Please reload and try again.`;

// The id of the record a form edits, or null if it adds one. A refresh may have removed the
// record and moved to another Trip.
function editedId(kind, id, rows) {
  if (!(document.getElementById(`${kind}-overlay-title`)?.textContent || "").startsWith("Edit")) return null;
  if (!rows.some((row) => row.id === id)) throw new Error(goneMessage(kind));
  return id;
}

// kind: "flight", "train" or "hotel". rows: its records in the selected Trip. editing: where `runtime` keeps the
// id of the one being edited. fill and read: its form; read gives null when something is missing.
// create, update and remove take what the API functions take.
export function createRecordActions(deps, { kind, rows, editing, fill, read, create, update, remove }) {
  const { getState, runtime, requireOnline, setOverlayEditMode, fullRefresh, renderApp } = deps;
  return {
    onEdit: (id) => {
      const record = rows().find((row) => row.id === id);
      if (!record) return window.alert(goneMessage(kind));
      runtime[editing] = id;
      fill(record);
      setOverlayEditMode(kind, true);
      renderApp();
    },
    onDelete: async (id, tripId = getState().selectedTripId) => {
      if (!requireOnline(runtime.isOffline)) return;
      await once(id, () => remove(getState().token, tripId, id));
      if (runtime[editing] === id) { fill(null); runtime[editing] = null; }
      await fullRefresh();
      renderApp();
    },
    onUpsert: async (event) => {
      event.preventDefault();
      if (!requireOnline(runtime.isOffline)) return;
      const tripId = tripOfForm(kind) || getState().selectedTripId;
      if (!tripId) throw new Error("Select a trip first.");
      const id = editedId(kind, runtime[editing], rows());
      const body = read();
      if (!body) return;
      const { token } = getState();
      const closed = await saveForm(event.target, `${kind}-overlay`, id, () => (id ? update(token, tripId, id, body) : create(token, tripId, body)));
      if (closed) runtime[editing] = null;
      if (![body].flat().some(({ passengerNames }) => isFor(shownPassenger(), passengerNames))) setTripPassenger(""); // or it would not be listed
      await fullRefresh();
      renderApp();
    }
  };
}
