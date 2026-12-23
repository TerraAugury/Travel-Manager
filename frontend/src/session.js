// Starting, reconnecting and showing stored data, for one signed-in User at a time.
import * as api from "./api.js";
import { clearSessionBackupHint, hasSessionBackupHint, isSignOutPending, isUnreachable, setLoginStatusMessage, setSessionBackupHint, signedInUserId, signOut } from "./authSessionHint.js";
import { clearOfflineData, getOfflineData, storeUser } from "./offlineCache.js";
import { cancelConfirm } from "./confirmDialog.js";
import { forgetTodayLiveCache } from "./insightsModules/todayLiveCache.js";
import { closeOverlay } from "./overlay.js";
import { refreshSessionIfNeeded } from "./sessionRefresh.js";
import { getState, setBootstrapping, setToken, setUser } from "./state.js";

const RETRY_MS = 30_000;

export function createSession({ runtime, setOffline, fullRefresh, resetScreens, renderApp }) {
  function show() {
    setBootstrapping(false);
    renderApp();
  }

  function showSignIn(message = "") {
    cancelConfirm();
    for (const id of ["flight-overlay", "train-overlay", "hotel-overlay", "trip-overlay", "merge-overlay", "settings-overlay", "share-overlay"]) closeOverlay(id);
    setToken(null);
    setUser(null);
    resetScreens();
    setOffline(false);
    setLoginStatusMessage(message);
    show();
  }

  // The server refused the session: the phone may be lost, or the User deactivated. Nothing stays on it,
  // unless only this window is out of date: the login cookie tells, and another window may be using it.
  async function forgetUser(userId) {
    const refused = await api.me(null).then(() => false, (error) => error?.status === 401);
    if (!refused || getState().user) return;
    clearSessionBackupHint();
    forgetTodayLiveCache(userId);
    await clearOfflineData();
  }

  function expire() {
    void forgetUser(getState().user?.id || signedInUserId());
    showSignIn("Session expired, please log in again");
  }

  // Shows what this device stored, until the User signs out. False if there is nothing.
  async function openStored() {
    const user = await getOfflineData("user");
    if (!user || !hasSessionBackupHint()) return false;
    setUser(user);
    setOffline(true);
    await fullRefresh({ stored: true });
    show();
    return true;
  }

  async function start() {
    if (isSignOutPending()) {
      await clearOfflineData();
      if (!(await signOut(api, null))) return showSignIn();
    }
    const before = getState().user;
    let auth = null;
    let failure = null;
    try {
      // Without a token this uses the login cookie.
      auth = await api.me(getState().token);
      if (!auth?.user) throw new Error("Missing user session payload.");
    } catch (error) {
      failure = error;
    }
    if (getState().user !== before) return; // signed out, or in, meanwhile
    if (failure) {
      const signedIn = hasSessionBackupHint();
      const unreachable = isUnreachable(failure);
      if (signedIn && unreachable && await openStored()) return;
      return signedIn && !unreachable ? expire() : showSignIn();
    }
    if (auth.token) setToken(auth.token);
    setUser(auth.user);
    setOffline(false);
    setSessionBackupHint(auth.user.id);
    await storeUser(auth.user);
    await refreshSessionIfNeeded(api, getState().token);
    await fullRefresh();
    show();
  }

  // The browser's "online" event does not tell when a failing server or weak wifi recovers.
  let busy = false;
  async function reconnect() {
    if (busy || !runtime.isOffline || !getState().user) return;
    busy = true;
    try {
      const answered = await api.me(getState().token).then(() => true, (error) => !isUnreachable(error));
      if (answered) await start();
    } finally {
      busy = false;
    }
  }

  function bindReconnect() {
    window.addEventListener?.("online", reconnect);
    window.addEventListener?.("focus", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    setInterval(reconnect, RETRY_MS).unref?.();
  }

  return { start, bindReconnect, expire };
}
