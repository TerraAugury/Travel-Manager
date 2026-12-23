// Merge trip: moves another Trip's flights, trains and hotels into the selected one.
import { confirmAction } from "./confirmDialog.js";
import { esc } from "./html.js";
import { openOverlay } from "./overlay.js";
import { buildTripSelectLabel } from "./render.js";
import { saveForm } from "./saves.js";
import { getState, setTripPassenger } from "./state.js";
import { refreshTripShareSummary, summarizePerson } from "./tripShareSummary.js";

// The Trips that can be merged into this one: only the Owner of both may do it.
export function mergeableTrips(trips, tripId) {
  return trips.filter((trip) => trip.id !== tripId && !trip.is_shared);
}

// Who can edit only one of the two Trips now, and so gets to edit more.
export function peopleGainingAccess(shares, tripIds) {
  const people = new Map();
  for (const share of shares) {
    if (share.trip_id && !tripIds.includes(share.trip_id)) continue;
    const person = people.get(share.shared_with_user_id) || { label: summarizePerson(share), trips: new Set() };
    for (const id of share.trip_id ? [share.trip_id] : tripIds) person.trips.add(id);
    people.set(share.shared_with_user_id, person);
  }
  return [...people.values()].filter(({ trips }) => trips.size < tripIds.length).map(({ label }) => label);
}

export function createMergeActions({ api, runtime, requireOnline, clearEventEditors, fullRefresh, renderApp }) {
  const labelOf = (id) => buildTripSelectLabel(getState().trips.find((trip) => trip.id === id));
  return {
    onOpenMerge: () => {
      const { trips, selectedTripId } = getState();
      runtime.mergingTripId = selectedTripId; // a refresh may select another Trip
      document.getElementById("merge-hint").textContent = `Its flights, trains and hotels move into ${labelOf(selectedTripId)}. The trip you choose here is then deleted.`;
      document.getElementById("merge-source").innerHTML = mergeableTrips(trips, selectedTripId)
        .map((trip) => `<option value="${esc(trip.id)}">${esc(buildTripSelectLabel(trip))}</option>`).join("");
      openOverlay("merge-overlay");
    },
    onMergeTrip: async (event) => {
      event.preventDefault();
      if (!requireOnline(runtime.isOffline)) return;
      const form = event.target;
      const { token } = getState();
      const tripId = runtime.mergingTripId;
      const sourceId = document.getElementById("merge-source").value;
      if (!sourceId) throw new Error("Choose a trip to merge.");
      const [into, from] = [labelOf(tripId), labelOf(sourceId)];
      const gaining = peopleGainingAccess(await api.listShares(token), [tripId, sourceId]);
      const access = gaining.length ? ` These people will be able to edit everything in the merged trip: ${gaining.join(", ")}.` : "";
      const agreed = await confirmAction({
        title: `Merge ${from} into ${into}?`,
        message: `All flights, trains and hotels move into ${into}, and ${from} is deleted.${access} You cannot undo this.`,
        confirmText: "Merge trips",
        overlayId: "merge-overlay"
      });
      if (!agreed) return;
      await saveForm(form, "merge-overlay", tripId, () => api.mergeTrips(token, tripId, sourceId));
      clearEventEditors();
      setTripPassenger(""); // or what came from the other Trip may not be listed
      await fullRefresh({ selectTripId: tripId });
      renderApp();
      await refreshTripShareSummary(getState().token, getState().selectedTripId, true);
    }
  };
}
