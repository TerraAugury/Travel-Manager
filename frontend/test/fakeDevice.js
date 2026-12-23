// A device around fakeApp.js: what it keeps when the app is closed, and a server that can fail.
import assert from "node:assert/strict";
import { el, forgetPageListeners, server, settle } from "./fakeApp.js";

// What survives closing the app: the offline copy and localStorage. The token does not.
export const stored = new Map();
globalThis.indexedDB = {
  open() {
    const request = {};
    const db = {
      transaction() {
        const tx = {};
        const done = () => setTimeout(() => tx.oncomplete?.(), 0);
        tx.objectStore = () => ({
          put(value, key) { stored.set(key, value); done(); },
          get(key) { const get = {}; queueMicrotask(() => { get.result = stored.get(key); get.onsuccess(); done(); }); return get; },
          clear() { stored.clear(); done(); }
        });
        return tx;
      }
    };
    queueMicrotask(() => { request.result = db; request.onsuccess(); });
    return request;
  }
};
export const local = new Map();
const storage = (map) => ({ getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) });
window.localStorage = storage(local);
window.sessionStorage = storage(new Map());
console.error = () => {}; // failures are provoked here
let listeners = {};
window.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
let tick = () => {};
globalThis.setInterval = (fn) => { tick = fn; return {}; };
export async function fire(type) { for (const fn of listeners[type] || []) await fn(); await settle(); }
export async function timerTick() { await tick(); await settle(); }

const timeout = AbortSignal.timeout.bind(AbortSignal);
AbortSignal.timeout = (ms) => timeout(net.mode === "hang" || net.impatient ? 30 : ms);

// "hang" never answers. `hold` keeps one path waiting until release(). "up", "down" (no connection), "broken" (500); `session` is the login cookie on the server.
let waiting = [];
export async function release() { net.hold = ""; waiting.splice(0).forEach((resolve) => resolve()); await settle(60); }
export const net = { mode: "up", session: true, logouts: 0, hold: "", fail: "", failMethod: "", failWith: [500, "Internal server error"], user: "u1", asked: [], unlimited: [], impatient: false };
let logins = 0;
const upFetch = globalThis.fetch;
const respond = async (url, options) => {
  if (url.startsWith("/src/")) return upFetch(url, options);
  net.asked.push(url.replace("/api", ""));
  if (!options?.signal) net.unlimited.push(url);
  if (net.mode === "down") throw new TypeError("Failed to fetch");
  if (net.mode === "hang") await new Promise((_, reject) => options.signal?.addEventListener("abort", () => reject(options.signal.reason)));
  const reply = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  if (net.mode === "broken") return reply(500, { error: "Internal server error" });
  const [status, error] = net.failWith;
  if (net.fail && url === `/api${net.fail}` && (!net.failMethod || net.failMethod === options?.method)) return reply(status, { error });
  const user = { id: net.user, email: `${net.user}@example.com` };
  if (url === "/api/auth/login") return reply(200, { token: `tok-login${++logins}`, user });
  if (!net.session) return reply(401, { error: "Missing bearer token." });
  if (url === "/api/auth/me") return reply(200, { token: "tok", user });
  if (url === "/api/auth/logout") { net.session = false; net.logouts += 1; return reply(200, { ok: true }); }
  return upFetch(url, options);
};

globalThis.fetch = async (url, options) => {
  const response = await respond(url, options); // decided now, delivered on release()
  if (net.hold && url === `/api${net.hold}`) await new Promise((resolve) => { waiting.push(resolve); });
  return response;
};

const { bootstrap } = await import("../src/bootstrap.js");
const { getState, setSelectedTripId, setToken, setTrips, setUser } = await import("../src/state.js");

export async function openApp(token = null) {
  listeners = {};
  forgetPageListeners();
  for (const id of ["logout-btn", "login-form", "trip-select", "trip-form", "trip-rename-btn", "trip-delete-btn", "trip-merge-btn", "merge-form", "new-trip-btn", "trip-edit-form", "flight-form", "hotel-form", "add-flight-btn", "flight-lookup-btn", "add-hotel-btn", "import-file", ...["flight", "hotel"].flatMap((form) => [`${form}-passenger-new`, `${form}-passenger-add-btn`])]) el(id).listeners = {};
  setToken(token); setUser(null); setTrips([]); setSelectedTripId(null);
  el("upcoming-list").innerHTML = "";
  await bootstrap();
  await settle();
}
export async function signOut() { el("logout-btn").dispatch("click"); await settle(); }
export const signInFormShown = () => !el("auth-panel").classList.contains("hidden") && el("app-panel").classList.contains("hidden");
export const offlineBanner = () => !el("offline-banner").classList.contains("hidden");
export const upcoming = () => el("upcoming-list").innerHTML.includes('data-edit-flight="next"');

export async function signedInDevice() {
  stored.clear(); local.clear();
  Object.assign(net, { mode: "up", session: true, logouts: 0, hold: "", fail: "", failMethod: "", failWith: [500, "Internal server error"], user: "u1", asked: [], impatient: false });
  server.trips = [{ id: "t1", name: "Trip", start_date: "2999-02-01", end_date: "2999-02-10", flights: [{
    id: "next", flight_number: "LH1", passenger_names: ["Alice"], created_at: "2026-01-01 08:00:00", departure_airport_code: "FRA",
    arrival_airport_code: "LHR", departure_scheduled: "2999-02-01T08:00:00.000Z", departure_scheduled_local: "2999-02-01T08:00"
  }] }];
  await openApp();
  assert.equal(signInFormShown(), false);
}
