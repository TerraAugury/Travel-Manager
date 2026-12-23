import { fillFlightForm } from "./forms.js";
import { applyManualRouteFallback, applySavedRouteFallback, rememberLookup, resetFlightLookupFallback, setFlightStatus } from "./flightFallbackState.js";
import { openingOf } from "./overlay.js";
import { readPassengers } from "./passengerPicker.js";

function textValue(id) {
  return (document.getElementById(id)?.value || "").trim();
}

export function bindFlightLookup({ lookupFn, lookupSavedRouteFn }) {
  const btn = document.getElementById("flight-lookup-btn");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    const fn = textValue("flight-number");
    const date = document.getElementById("flight-lookup-date")?.value || "";
    if (!fn) return setFlightStatus("⚠ Enter the flight number first, for example LH400.");
    if (!date) return setFlightStatus("⚠ Choose the travel date first.");
    const opening = openingOf("flight-overlay");
    const outdated = () => openingOf("flight-overlay") !== opening; // the form shows another flight now
    btn.disabled = true;
    setFlightStatus(`Looking up ${fn}…`);
    try {
      const lookup = await lookupFn(fn, date);
      if (outdated()) return;
      resetFlightLookupFallback();
      fillFlightForm({
        ...lookup,
        pnr: lookup?.pnr || textValue("flight-pnr"),
        passenger_names: readPassengers("flight")
      });
      rememberLookup();
      setFlightStatus("✓ Details auto-filled");
    } catch (providerError) {
      const message = providerError?.message || "Lookup failed.";
      try {
        const route = await lookupSavedRouteFn(fn);
        if (outdated()) return;
        if (!route) throw new Error("No saved route.");
        applySavedRouteFallback(route, date, message);
      } catch {
        if (outdated()) return;
        applyManualRouteFallback(date, message);
      }
    } finally {
      btn.disabled = false;
    }
  });
}
