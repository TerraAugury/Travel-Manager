// Browsers can refuse access to storage: then there is none.
export function getLocalStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage || null;
  } catch {
    return null;
  }
}
