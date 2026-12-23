import { getLocalStorage } from "./storage.js";

const LAST_REFRESH_KEY = "tm_last_refresh";
const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function refreshSessionIfNeeded(api, token) {
  if (!token) return false;
  const now = Date.now();
  const storage = getLocalStorage();
  const last = Number(storage?.getItem(LAST_REFRESH_KEY) || 0);
  if (Number.isFinite(last) && now - last < REFRESH_INTERVAL_MS) return false;
  try {
    await api.refresh(token);
    storage?.setItem(LAST_REFRESH_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}
