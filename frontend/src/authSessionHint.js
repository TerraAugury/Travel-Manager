import { getLocalStorage } from "./storage.js";

// The id of the User signed in on this device, kept when the app is closed ("1" in older versions).
const BACKUP_KEY = "tm_session_backup";
const SIGN_OUT_PENDING_KEY = "tm_sign_out_pending";

function loginStatusEl() {
  return typeof document === "undefined" ? null : document.getElementById("login-status-msg");
}

export function setSessionBackupHint(userId) {
  getLocalStorage()?.setItem(BACKUP_KEY, String(userId || "1"));
  getLocalStorage()?.removeItem(SIGN_OUT_PENDING_KEY);
}

export function signedInUserId() {
  return getLocalStorage()?.getItem(BACKUP_KEY) || "";
}

export function hasSessionBackupHint() {
  return Boolean(signedInUserId());
}

export function clearSessionBackupHint() {
  getLocalStorage()?.removeItem(BACKUP_KEY);
}

// Ends the session; marks it at once, then tells the server. If the server cannot be reached
// its login cookie stays valid, so the next start has to try again. Never throws.
export async function signOut(api, token) {
  clearSessionBackupHint();
  getLocalStorage()?.setItem(SIGN_OUT_PENDING_KEY, "1");
  try {
    await api.logout(token);
  } catch (error) {
    if (isUnreachable(error)) return false;
  }
  getLocalStorage()?.removeItem(SIGN_OUT_PENDING_KEY);
  return true;
}

export function isSignOutPending() {
  return Boolean(getLocalStorage()?.getItem(SIGN_OUT_PENDING_KEY));
}

// No usable answer from the server, as opposed to a refusal such as 401.
export function isUnreachable(error) {
  return !error?.status || error.status >= 500;
}

export function setLoginStatusMessage(message = "") {
  const el = loginStatusEl();
  if (!el) return;
  const text = String(message || "").trim();
  el.textContent = text;
  el.classList.toggle("hidden", !text);
}
