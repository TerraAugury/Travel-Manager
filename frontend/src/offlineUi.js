const OFFLINE_WRITE_MESSAGE = "You are offline. This action requires an internet connection.";

export const ADD_BUTTONS = ["add-flight-btn", "add-train-btn", "add-hotel-btn"];

export function requireOnline(isOffline) {
  if (!isOffline) return true;
  window.alert(OFFLINE_WRITE_MESSAGE);
  return false;
}

export function syncOfflineUi(isOffline) {
  document.getElementById("offline-banner")?.classList.toggle("hidden", !isOffline);
  if (!isOffline) return;
  for (const id of ADD_BUTTONS) {
    const button = document.getElementById(id);
    if (button) button.disabled = true;
  }
}
