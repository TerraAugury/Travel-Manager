import { signedInUserId } from "./authSessionHint.js";

const DB_NAME = "tm-offline";
const DB_VERSION = 1;
const STORE_NAME = "cache";
const LAST_REFRESH_KEY = "__meta:last_refresh_at";
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

let dbPromise = null;
let persistRequestPromise = null;

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed."));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted."));
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed."));
  });
}

function resetDbPromiseOnClose(db) {
  db.onclose = () => { dbPromise = null; };
  db.onversionchange = () => {
    db.close();
    dbPromise = null;
  };
}

function requestPersistentStorage() {
  if (persistRequestPromise) return persistRequestPromise;
  persistRequestPromise = Promise.resolve().then(async () => {
    try {
      const storage = typeof navigator === "undefined" ? null : navigator.storage || null;
      if (typeof storage?.persist === "function") await storage.persist();
    } catch {
      // Best-effort request only.
    }
  });
  return persistRequestPromise;
}

export function openOfflineDb() {
  if (dbPromise) return dbPromise;
  requestPersistentStorage().catch(() => {});
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => {
      const db = request.result;
      resetDbPromiseOnClose(db);
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Failed to open offline cache DB."));
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("Offline cache DB open blocked."));
    };
  });
  return dbPromise;
}

// userId: whose data it is. A late reply must not be stored once they signed out, nor for the next User.
export async function setOfflineData(key, data, userId) {
  try {
    const db = await openOfflineDb();
    if (!userId || signedInUserId() !== String(userId)) return;
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(data, String(key));
    await transactionDone(tx);
  } catch {
    // Best-effort cache only.
  }
}

export async function getOfflineData(key) {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NAME, "readonly");
    const value = await requestToPromise(tx.objectStore(STORE_NAME).get(String(key)));
    await transactionDone(tx);
    return value ?? null;
  } catch {
    return null;
  }
}

export async function clearOfflineData() {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    await transactionDone(tx);
  } catch {
    // Best-effort cache only.
  }
}

// The device keeps one User's data at a time.
export async function storeUser(user) {
  if (signedInUserId() !== String(user.id)) return;
  if ((await getOfflineData("user"))?.id !== user.id) await clearOfflineData();
  await setOfflineData("user", user, user.id);
}

export async function getOfflineCacheLastRefreshAt() {
  const raw = await getOfflineData(LAST_REFRESH_KEY);
  const ts = Number(raw || 0);
  return Number.isFinite(ts) && ts > 0 ? ts : 0;
}

export async function markOfflineCacheRefreshed(ts = Date.now()) {
  const safeTs = Number(ts || 0) || Date.now();
  await setOfflineData(LAST_REFRESH_KEY, safeTs, signedInUserId());
}

export async function refreshOfflineCacheIfStale(refreshFn, maxAgeMs = THREE_DAYS_MS) {
  if (typeof refreshFn !== "function") return false;
  const threshold = Number(maxAgeMs || 0) || THREE_DAYS_MS;
  const lastRefreshAt = await getOfflineCacheLastRefreshAt();
  if (lastRefreshAt && Date.now() - lastRefreshAt < threshold) return false;
  try {
    await refreshFn();
    await markOfflineCacheRefreshed();
    return true;
  } catch {
    return false;
  }
}
