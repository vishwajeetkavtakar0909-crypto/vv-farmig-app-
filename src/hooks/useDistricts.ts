import { useState, useEffect, useCallback } from "react";
import { cachedGetJson, getCached, invalidateCacheByPrefix } from "../lib/cache";
import {
  AGRICULTURAL_DISTRICTS,
  type DistrictData,
  type TalukaData,
} from "../data/locations";

export interface DistrictCounts {
  [districtName: string]: { marketplace: number; machines: number };
}

const DISTRICTS_URL = "/api/districts";
const DISTRICTS_TTL_MS = 5 * 60 * 1000;

export function useDistricts() {
  const [districts, setDistricts] = useState<DistrictData[]>(AGRICULTURAL_DISTRICTS);
  const [counts, setCounts] = useState<DistrictCounts>({});
  const [loading, setLoading] = useState(false);

  const applyData = useCallback((data: any) => {
    const customRows: any[] = Array.isArray(data?.customRows) ? data.customRows : [];
    if (data?.counts && typeof data.counts === "object") {
      setCounts(data.counts);
    }

    if (customRows.length === 0) {
      setDistricts(AGRICULTURAL_DISTRICTS);
      return;
    }

    const merged = AGRICULTURAL_DISTRICTS.map((d) => ({
      ...d,
      subDistricts: [...d.subDistricts],
    }));

    for (const row of customRows) {
      const dName = String(row.district || "").trim();
      const tName = String(row.taluka || "").trim();
      if (!dName || !tName) continue;
      const taluka: TalukaData = {
        name: tName,
        nameMr: String(row.taluka_mr || tName),
        nameHi: String(row.taluka_hi || tName),
        pincode: String(row.pincode || ""),
        lat: Number.isFinite(Number(row.lat)) ? Number(row.lat) : 18.5204,
        lng: Number.isFinite(Number(row.lng)) ? Number(row.lng) : 73.8567,
      };
      const existing = merged.find((x) => x.name.toLowerCase() === dName.toLowerCase());
      if (existing) {
        if (!existing.subDistricts.some((s) => s.name.toLowerCase() === tName.toLowerCase())) {
          existing.subDistricts.push(taluka);
        }
      } else {
        merged.push({
          name: dName,
          nameMr: String(row.district_mr || dName),
          nameHi: String(row.district_hi || dName),
          lat: taluka.lat,
          lng: taluka.lng,
          defaultPincode: taluka.pincode,
          state: "Maharashtra",
          isCustom: true,
          subDistricts: [taluka],
        });
      }
    }
    setDistricts(merged);
  }, []);

  const refresh = useCallback(
    async (force = false) => {
      const cached = getCached<any>(DISTRICTS_URL);
      if (cached && !force) {
        applyData(cached.data);
        if (cached.isFresh) return;
      } else if (!cached) {
        setLoading(true);
      }
      if (force) invalidateCacheByPrefix(DISTRICTS_URL);
      try {
        const data = await cachedGetJson<any>(DISTRICTS_URL, { force, ttlMs: DISTRICTS_TTL_MS });
        applyData(data);
      } catch {
        // Keep built-in or cached districts available offline
      } finally {
        setLoading(false);
      }
    },
    [applyData]
  );

  useEffect(() => {
    refresh(false);
  }, [refresh]);

  return { districts, counts, loading, refresh: () => refresh(true) };
}
