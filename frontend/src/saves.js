import { setLoginStatusMessage } from "./authSessionHint.js";
import { cancelConfirm } from "./confirmDialog.js";
import { closeOverlay, openingOf } from "./overlay.js";
import { getState } from "./state.js";

export function reasonOf(error) {
  if (error?.status >= 500) return "The server had a problem. Please try again.";
  return error?.message || "Something went wrong. Please try again.";
}

const REPEATED = new Error("Already being saved.");
const running = new Set();

// Runs one write per form or record at a time: a second tap does nothing until the first is
// answered. It covers only the request, so the next save need not wait for the screens.
export async function once(key, write) {
  if (running.has(key)) throw REPEATED;
  running.add(key);
  try {
    return await write();
  } finally {
    running.delete(key);
  }
}

// Saves the record a form shows (recordId, or none for a new one), then closes the form,
// unless it was opened for another record meanwhile. Returns whether it was closed.
export async function saveForm(form, overlayId, recordId, write) {
  const opening = openingOf(overlayId);
  await once(`${overlayId}:${recordId || `new ${opening}`}`, write);
  if (openingOf(overlayId) !== opening) return false;
  form.reset();
  cancelConfirm(overlayId);
  closeOverlay(overlayId);
  return true;
}

// Every action a User can take: if it fails, say why. After a refused session, ask to sign in.
export function withMessages(actions, sessionEnded) {
  const wrap = (name, action) => async (...args) => {
    const { token } = getState();
    try {
      return await action(...args);
    } catch (error) {
      if (error === REPEATED) return;
      console.error(error);
      // A late reply: this session is over, and someone may have signed in since.
      if (name !== "onLogin" && getState().token !== token) return;
      if (error?.status === 401 && name !== "onLogin") sessionEnded();
      else if (name === "onLogin") setLoginStatusMessage(reasonOf(error));
      else window.alert(reasonOf(error));
    }
  };
  return Object.fromEntries(Object.entries(actions).map(([name, action]) => [name, wrap(name, action)]));
}
