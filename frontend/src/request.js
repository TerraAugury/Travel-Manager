// One request to the server, with its limits and what goes wrong.
import { API_BASE } from "./config.js";

// A connection that hangs counts as none.
export const LIMIT_MS = { start: 8_000, read: 20_000, write: 30_000, upload: 300_000 };
export const quickly = () => ({ signal: AbortSignal.timeout?.(LIMIT_MS.start) });

export async function request(path, options = {}, token = null) {
  const writes = Boolean(options.method) && !path.startsWith("/auth/");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let response;
  let body;
  try {
    const signal = AbortSignal.timeout?.(writes ? LIMIT_MS.write : LIMIT_MS.read);
    response = await fetch(`${API_BASE}${path}`, { signal, ...options, headers, credentials: "include" });
    const text = await response.text();
    body = text ? JSON.parse(text) : null;
  } catch (cause) {
    // The server is there, but does not know this address: it is older than this app.
    if (response?.status === 404) throw Object.assign(new Error("The server does not know this yet.", { cause }), { status: 404, unknownRoute: true });
    // No connection, a timeout, or a page that is not ours. Has no `status`: see isUnreachable().
    const advice = writes && cause?.name === "TimeoutError"
      ? "The server did not answer in time. Check whether it was saved before trying again."
      : "The server could not be reached. Check your connection and try again.";
    throw new Error(advice, { cause });
  }
  if (!response.ok) {
    const message = body?.error || `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.body = body;
    error.resetAt = Number(body?.resetAt || 0) || null;
    throw error;
  }
  return body;
}
