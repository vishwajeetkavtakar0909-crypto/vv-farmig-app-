// Centralized API client supporting same-origin web/PWA and mobile browsers.
// Persists only the opaque server-signed session token alongside HttpOnly cookies so a verified
// login stays active across refreshes and app reopens until the user explicitly signs out.

const SESSION_STORAGE_KEY = "vv_session_token";

function readStoredToken(): string | null {
  try {
    const val = localStorage.getItem(SESSION_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

let activeAuthToken: string | null = readStoredToken();

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export function setAuthToken(token: string | null) {
  activeAuthToken = token && token.trim() ? token.trim() : null;
  try {
    if (activeAuthToken) {
      localStorage.setItem(SESSION_STORAGE_KEY, activeAuthToken);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function getAuthToken(): string | null {
  return activeAuthToken;
}

export function clearAuthToken() {
  activeAuthToken = null;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (activeAuthToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${activeAuthToken}`);
  }
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(apiUrl(path), {
    ...init,
    headers,
    credentials: "include",
  });
}
