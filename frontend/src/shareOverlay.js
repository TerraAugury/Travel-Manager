import * as api from "./api.js";
import { esc } from "./html.js";
import { closeOverlay, openOverlay } from "./overlay.js";
import { reasonOf } from "./saves.js";
import { getState } from "./state.js";
import { refreshTripShareSummary, summarizePerson } from "./tripShareSummary.js";

// Refusals of the server that need more than its own words.
const REFUSALS = {
  "User not found.": (email) => `Nobody signs in with ${email}. Check the address, or ask an Admin to add this person as a User.`,
  "Share already exists.": (email) => `${email} already has access. See the list below.`
};

let currentToken = null;
let currentTripId = null;
let isBound = false;

function setStatus(text) {
  const status = document.getElementById("share-status");
  if (status) status.textContent = text || "";
}

function renderList(items) {
  const list = document.getElementById("share-list");
  if (!list) return;
  if (!Array.isArray(items) || items.length === 0) {
    list.innerHTML = '<p class="hint">Not shared with anyone yet.</p>';
    return;
  }
  list.innerHTML = items.map((item) => {
    const who = esc(summarizePerson(item));
    const trip = getState().trips.find((row) => row.id === item?.trip_id);
    const what = item?.trip_id ? esc(trip?.name || "One trip") : "All my trips";
    return `<div class="share-row"><div>${who}<div class="hint">${what}</div></div><button type="button" class="btn btn-ghost btn-xs" data-share-id="${esc(item?.id)}" aria-label="Remove access for ${who}: ${what}">Remove</button></div>`;
  }).join("");
}

async function reloadShares() {
  if (!currentToken) return;
  const items = await api.listShares(currentToken);
  renderList(items);
}

function bindHandlers() {
  if (isBound) return;
  isBound = true;
  document.getElementById("trip-share-btn")?.addEventListener("click", async () => {
    const state = getState();
    if (!state.token) return;
    openOverlay("share-overlay");
    await renderShareOverlay(state.token, state.selectedTripId);
  });
  document.getElementById("close-share-overlay")?.addEventListener("click", () => closeOverlay("share-overlay"));
  document.getElementById("cancel-share-btn")?.addEventListener("click", () => closeOverlay("share-overlay"));
  document.querySelector('[data-share-overlay-close="1"]')?.addEventListener("click", () => closeOverlay("share-overlay"));
  document.getElementById("share-submit-btn")?.addEventListener("click", async () => {
    const emailInput = document.getElementById("share-email");
    const all = document.getElementById("share-scope-all")?.checked;
    const email = String(emailInput?.value || "").trim();
    if (!email) return setStatus("Enter the email address of the person to share with.");
    if (!currentToken) return setStatus("Sign in again to share trips.");
    if (!all && !currentTripId) return setStatus("Select a trip first, or choose All my trips.");
    const btn = document.getElementById("share-submit-btn");
    if (btn) btn.disabled = true;
    setStatus("Sharing…");
    try {
      await api.createShare(currentToken, { email, tripId: all ? null : currentTripId });
      if (emailInput) emailInput.value = "";
      setStatus(`${email} can now edit ${all ? "all your trips" : "this trip"}.`);
      await reloadShares();
      await refreshTripShareSummary(currentToken, currentTripId, true);
    } catch (error) {
      setStatus(REFUSALS[error?.message]?.(email) || reasonOf(error));
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  document.getElementById("share-list")?.addEventListener("click", async (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-share-id]") : null;
    const shareId = btn?.getAttribute("data-share-id");
    if (!shareId || !currentToken) return;
    try {
      await api.deleteShare(currentToken, shareId);
      setStatus("Access removed.");
      await reloadShares();
      document.getElementById("share-list")?.focus(); // the button that had the focus is gone
      await refreshTripShareSummary(currentToken, currentTripId, true);
    } catch (error) {
      setStatus(reasonOf(error));
    }
  });
}

export async function renderShareOverlay(token, tripId) {
  bindHandlers();
  currentToken = token || null;
  currentTripId = tripId || null;
  // Never more than this Trip unless the User asks for it.
  document.getElementById(currentTripId ? "share-scope-trip" : "share-scope-all").checked = true;
  setStatus("");
  try {
    await reloadShares();
  } catch (error) {
    renderList([]);
    setStatus(reasonOf(error));
  }
}

bindHandlers();
