import { apiFetch } from "./api";

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
}

const DEFAULT_TTL_MS = 2 * 60 * 1000; // 2 minutes fresh window; stale data still displays immediately
const MAX_ENTRIES = 120;

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();
const rateLimitCooldowns = new Map<string, number>();

/**
 * Return cached value immediately (even if stale) so switching tabs renders instantaneously.
 */
export function getCached<T = any>(key: string): { data: T; isFresh: boolean; timestamp: number } | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  // Touch LRU order
  responseCache.delete(key);
  responseCache.set(key, entry);
  return {
    data: entry.data as T,
    isFresh: Date.now() - entry.timestamp < DEFAULT_TTL_MS,
    timestamp: entry.timestamp,
  };
}

export function setCached<T = any>(key: string, data: T): void {
  if (responseCache.size >= MAX_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { data, timestamp: Date.now() });
}

export function invalidateCacheByPrefix(prefix: string): void {
  for (const key of Array.from(responseCache.keys())) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
  for (const key of Array.from(inFlightRequests.keys())) {
    if (key.startsWith(prefix)) {
      inFlightRequests.delete(key);
    }
  }
  for (const key of Array.from(rateLimitCooldowns.keys())) {
    if (key.startsWith(prefix)) {
      rateLimitCooldowns.delete(key);
    }
  }
}

export function clearApiCache(): void {
  responseCache.clear();
  inFlightRequests.clear();
  rateLimitCooldowns.clear();
}

/**
 * Delete service worker runtime caches for API responses (called on logout / account delete).
 */
export async function clearServiceWorkerApiCaches(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const names = await window.caches.keys();
    await Promise.all(
      names
        .filter((n) => n.includes("api") || n === "vv-farming-public-api")
        .map((n) => window.caches.delete(n))
    );
  } catch {
    // Ignore restricted cache storage errors
  }
}

/**
 * Deduplicated GET JSON fetch with in-memory caching and 429 cooldown backoff.
 * - If force is false and cache is fresh (within ttlMs), returns cached data without a network hit.
 * - Deduplicates concurrent requests to the exact same URL so districts/weather/mandi never double-fetch.
 */
export async function cachedGetJson<T = any>(
  url: string,
  options?: { force?: boolean; ttlMs?: number; signal?: AbortSignal }
): Promise<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  const force = Boolean(options?.force);

  const cooldownUntil = rateLimitCooldowns.get(url) || 0;
  if (Date.now() < cooldownUntil) {
    const stale = responseCache.get(url);
    if (stale) return stale.data as T;
    throw new Error("HTTP 429");
  }

  if (!force) {
    const entry = responseCache.get(url);
    if (entry && Date.now() - entry.timestamp < ttlMs) {
      return entry.data as T;
    }
    const existing = inFlightRequests.get(url);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const reqPromise = apiFetch(url, { signal: options?.signal })
    .then(async (res) => {
      if (res.status === 429) {
        const retryHeader = Number(res.headers.get("Retry-After"));
        const waitSec = Number.isFinite(retryHeader) && retryHeader > 0 ? Math.min(60, retryHeader) : 15;
        rateLimitCooldowns.set(url, Date.now() + waitSec * 1000);
        const stale = responseCache.get(url);
        if (stale) return stale.data as T;
        throw new Error("HTTP 429");
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      rateLimitCooldowns.delete(url);
      const data = (await res.json()) as T;
      setCached(url, data);
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(url);
    });

  inFlightRequests.set(url, reqPromise);
  return reqPromise;
}
