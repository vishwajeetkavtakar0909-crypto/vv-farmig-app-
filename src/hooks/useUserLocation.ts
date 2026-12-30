import { useState, useCallback } from "react";

export interface UserLocation {
  mode: "gps" | "area";
  lat: number;
  lng: number;
  label: string;
  district?: string;
  sub_district?: string;
  pincode?: string;
}

const STORAGE_KEY = "vv_user_location";

function readStoredLocation(): UserLocation | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.lat === "number" &&
      typeof parsed.lng === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng) &&
      (parsed.lat !== 0 || parsed.lng !== 0)
    ) {
      return parsed as UserLocation;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function useUserLocation() {
  const [location, setLocationState] = useState<UserLocation | null>(() => readStoredLocation());

  const setLocation = useCallback((next: UserLocation | null) => {
    setLocationState(next);
    try {
      if (next) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearLocation = useCallback(() => setLocation(null), [setLocation]);

  return { location, setLocation, clearLocation };
}
