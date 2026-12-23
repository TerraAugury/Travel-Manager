import * as api from "./api.js";
import { signedInUserId } from "./authSessionHint.js";
import { refreshOfflineCacheIfStale, setOfflineData, storeUser } from "./offlineCache.js";
import { getState } from "./state.js";

async function refreshTripCaches(token, trips, userId) {
  await Promise.all(trips.map(async ({ id }) => {
    const [flights, trains, hotels, passengers] = await Promise.all([
      api.listFlights(token, id),
      api.listTrains(token, id),
      api.listHotels(token, id),
      api.listPassengers(token, id)
    ]);
    await Promise.all([
      setOfflineData(`flights:${id}`, flights, userId),
      setOfflineData(`trains:${id}`, trains, userId),
      setOfflineData(`hotels:${id}`, hotels, userId),
      setOfflineData(`passengers:${id}`, passengers, userId)
    ]);
  }));
}

export async function refreshOfflineCacheFromNetwork() {
  const userId = signedInUserId();
  if (!userId) throw new Error("Signed out.");
  const auth = await api.me(getState().token);
  // The login cookie can outlive a sign-out, and another User may sign in meanwhile.
  if (String(auth?.user?.id) !== userId) throw new Error("Not the signed-in User.");
  const token = auth.token || getState().token;
  await storeUser(auth.user);
  const trips = await api.listTrips(token);
  await setOfflineData("trips", trips, userId);
  await refreshTripCaches(token, trips, userId);
  return true;
}

export async function refreshOfflineCacheFromNetworkIfStale() {
  return refreshOfflineCacheIfStale(refreshOfflineCacheFromNetwork);
}

export function bindOfflineCacheMaintenance({
  doc = typeof document === "undefined" ? null : document,
  serviceWorker = typeof navigator === "undefined" ? null : navigator.serviceWorker || null,
  refreshFn = refreshOfflineCacheFromNetworkIfStale
} = {}) {
  if (!doc || typeof refreshFn !== "function") return () => {};
  const run = () => Promise.resolve(refreshFn()).catch(() => {});
  const onVisible = () => { if (doc.visibilityState === "visible") run(); };
  const onMessage = (event) => { if (event?.data?.type === "tm-offline-cache-refresh") run(); };
  doc.addEventListener("visibilitychange", onVisible);
  serviceWorker?.addEventListener?.("message", onMessage);
  if (doc.visibilityState === "visible") run();
  return () => {
    doc.removeEventListener("visibilitychange", onVisible);
    serviceWorker?.removeEventListener?.("message", onMessage);
  };
}
