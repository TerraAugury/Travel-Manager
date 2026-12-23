const COUNTDOWN_TICK_MS = 60000;
let tickerId = null;

export function nextUpdateSuffix(refreshedAt, refreshWindowMs, now = Date.now()) {
  const refreshedMs = Number(refreshedAt || 0);
  if (!Number.isFinite(refreshedMs) || refreshedMs <= 0) return "";
  const resetAt = refreshedMs + Number(refreshWindowMs || 0);
  if (!Number.isFinite(resetAt)) return "";
  if (now >= resetAt) return "Next update possible now.";
  const minutes = Math.max(1, Math.ceil((resetAt - now) / 60000));
  return `Next update possible in ${minutes} min.`;
}

export function stopTodayCountdownTicker() {
  if (!tickerId) return;
  clearInterval(tickerId);
  tickerId = null;
}

// Calls countDown every minute.
export function startTodayCountdownTicker(countDown) {
  stopTodayCountdownTicker();
  if (typeof window !== "undefined") tickerId = setInterval(countDown, COUNTDOWN_TICK_MS);
}
