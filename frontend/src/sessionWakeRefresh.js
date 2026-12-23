import * as api from "./api.js";
import { getState } from "./state.js";

const DEFAULT_THROTTLE_MS = 15_000;

// Extends the session when the User returns to the app.
export function createWakeRefreshPing({ now = () => Date.now(), throttleMs = DEFAULT_THROTTLE_MS } = {}) {
  let lastPingAt = 0;
  return async function ping() {
    const currentTime = Number(now()) || 0;
    if (lastPingAt && currentTime - lastPingAt < throttleMs) return false;
    lastPingAt = currentTime;
    try {
      await api.refresh(getState().token);
      return true;
    } catch {
      return false;
    }
  };
}

export function bindWakeRefreshPing(ping, {
  win = typeof window === "undefined" ? null : window,
  doc = typeof document === "undefined" ? null : document
} = {}) {
  if (typeof ping !== "function" || !win || !doc) return () => {};
  const onVisible = () => { if (doc.visibilityState === "visible") ping(); };
  const onFocus = () => { ping(); };
  doc.addEventListener("visibilitychange", onVisible);
  win.addEventListener("focus", onFocus);
  return () => {
    doc.removeEventListener("visibilitychange", onVisible);
    win.removeEventListener("focus", onFocus);
  };
}
