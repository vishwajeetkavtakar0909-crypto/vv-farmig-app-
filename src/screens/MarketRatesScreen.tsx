import React, { useState, useEffect, useCallback } from "react";
import { TrendingUp, RefreshCw, Search, Calendar, MapPin, Database } from "lucide-react";
import type { Language } from "../translations";
import { cachedGetJson, getCached } from "../lib/cache";
import { useDebounce } from "../hooks/useDebounce";
import { getDistrictLabel, type DistrictData } from "../data/locations";

interface MandiRateRow {
  id?: number;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety?: string;
  min_price: number | null;
  max_price: number | null;
  modal_price: number | null;
  unit: string;
  arrival_date: string;
  fetched_at: string;
  is_demo?: boolean;
}

interface MarketRatesScreenProps {
  language: Language;
  selectedDistrict: string;
  districts: DistrictData[];
  onSelectDistrict: (d: string) => void;
}

export default function MarketRatesScreen({
  language,
  selectedDistrict,
  districts,
  onSelectDistrict,
}: MarketRatesScreenProps) {
  const [rates, setRates] = useState<MandiRateRow[]>([]);
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [stale, setStale] = useState<boolean>(false);
  const [lastFetched, setLastFetched] = useState<string | null>(null);
  const [message, setMessage] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commodityQuery, setCommodityQuery] = useState("");
  const [marketQuery, setMarketQuery] = useState("");
  const debouncedCommodity = useDebounce(commodityQuery, 300);
  const debouncedMarket = useDebounce(marketQuery, 300);
  const reqIdRef = React.useRef(0);

  const currentObj = districts.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase());
  const districtLabel = currentObj ? getDistrictLabel(currentObj, language) : selectedDistrict;

  const fetchRates = useCallback(
    async (forceRefresh = false) => {
      const reqId = ++reqIdRef.current;
      const qs = new URLSearchParams({
        district: selectedDistrict,
        state: "Maharashtra",
      });
      if (debouncedCommodity.trim()) qs.set("commodity", debouncedCommodity.trim());
      if (debouncedMarket.trim()) qs.set("market", debouncedMarket.trim());
      if (forceRefresh) qs.set("refresh", "true");
      const url = `/api/mandi-rates?${qs.toString()}`;
      const cached = !forceRefresh ? getCached<any>(url) : null;
      if (cached) {
        setRates(Array.isArray(cached.data?.rates) ? cached.data.rates : []);
        setIsDemo(Boolean(cached.data?.isDemo));
        setStale(Boolean(cached.data?.stale));
        setLastFetched(cached.data?.lastFetched || null);
        setMessage(cached.data?.message || "");
        setLoading(false);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await cachedGetJson<any>(url, { force: forceRefresh, ttlMs: 5 * 60 * 1000 });
        if (reqId !== reqIdRef.current) return;
        setRates(Array.isArray(data.rates) ? data.rates : []);
        setIsDemo(Boolean(data.isDemo));
        setStale(Boolean(data.stale));
        setLastFetched(data.lastFetched || null);
        setMessage(data.message || "");
      } catch {
        if (reqId !== reqIdRef.current) return;
        if (!cached) {
          setError(
            language === "mr"
              ? "बाजारभाव लोड करता आले नाहीत. पुन्हा प्रयत्न करा."
              : language === "hi"
                ? "मंडी भाव लोड नहीं हो सके। फिर से प्रयास करें।"
                : "Could not load market rates. Please try again."
          );
        }
      } finally {
        if (reqId === reqIdRef.current) setLoading(false);
      }
    },
    [selectedDistrict, debouncedCommodity, debouncedMarket, language]
  );

  useEffect(() => {
    fetchRates(false);
  }, [fetchRates]);

  const title =
    language === "mr"
      ? `${districtLabel} बाजारभाव (Agmarknet)`
      : language === "hi"
        ? `${districtLabel} मंडी भाव (Agmarknet)`
        : `${districtLabel} Market Rates`;

  const subtitle =
    language === "mr"
      ? "अधिकृत data.gov.in / Agmarknet वरील किमान, कमाल व सर्वसाधारण (मॉडल) दर. आम्ही कधीही खोटे दर दाखवत नाही."
      : language === "hi"
        ? "आधिकारिक data.gov.in / Agmarknet से न्यूनतम, अधिकतम और मॉडल भाव। हम कभी भी अनुमानित भाव नहीं दिखाते।"
        : "Official data.gov.in / Agmarknet min, max, and modal prices cached on the server. Sample prices are never invented.";

  return (
    <div className="space-y-4 pb-8 max-w-5xl mx-auto">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <TrendingUp size={22} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">{title}</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchRates(true)}
            disabled={loading}
            className="min-h-[44px] px-4 rounded-2xl bg-primary text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>{language === "mr" ? "ताजे दर पहा" : language === "hi" ? "ताज़ा भाव देखें" : "Refresh Rates"}</span>
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={selectedDistrict}
            onChange={(e) => onSelectDistrict(e.target.value)}
            aria-label="Select district"
            className="min-h-[44px] px-3 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold"
          >
            {districts.map((d) => (
              <option key={d.name} value={d.name}>
                {getDistrictLabel(d, language)}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={commodityQuery}
              onChange={(e) => setCommodityQuery(e.target.value)}
              placeholder={
                language === "mr" ? "पीक शोधा (उदा. कांदा, टोमॅटो)" : language === "hi" ? "फसल खोजें (जैसे प्याज)" : "Crop (e.g. Onion, Tomato)"
              }
              className="w-full min-h-[44px] pl-9 pr-3 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
            />
          </div>

          <input
            type="search"
            value={marketQuery}
            onChange={(e) => setMarketQuery(e.target.value)}
            placeholder={
              language === "mr" ? "बाजार समिती (उदा. पुणे, बारामती)" : language === "hi" ? "मंडी नाम (जैसे पुणे)" : "Market (e.g. Pune, Baramati)"
            }
            className="w-full min-h-[44px] px-3 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
          />
        </div>

        {/* Source & Freshness Status */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Database size={13} /> {isDemo ? (language === "mr" ? "DEMO संदर्भ दर (थेट नाही)" : language === "hi" ? "DEMO संदर्भ भाव (लाइव नहीं)" : "DEMO Reference Data (Not Live)") : "data.gov.in / Agmarknet"}
          </span>
          {isDemo && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-extrabold">DEMO</span>
          )}
          {lastFetched && (
            <span className="inline-flex items-center gap-1">
              <Calendar size={13} />
              {language === "mr" ? "शेवटचे अपडेट:" : language === "hi" ? "अंतिम अपडेट:" : "Last cached:"}{" "}
              {new Date(lastFetched).toLocaleString()}
            </span>
          )}
          {stale && lastFetched && (
            <span className="text-amber-700 dark:text-amber-300 font-bold">
              {language === "mr" ? "(जुना डेटा)" : language === "hi" ? "(पुराना डेटा)" : "(Cached / older than 6h)"}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-3xl p-4 text-red-700 dark:text-red-300 text-xs font-bold flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => fetchRates(true)}
            className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
          >
            {language === "mr" ? "पुन्हा प्रयत्न" : language === "hi" ? "पुनः प्रयास" : "Retry"}
          </button>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-stone-200/70 dark:bg-stone-800 animate-pulse" />
          ))}
        </div>
      ) : rates.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 text-center space-y-2">
          <TrendingUp size={30} className="mx-auto text-stone-400" />
          <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            {language === "mr"
              ? `${districtLabel} साठी सध्या बाजारभाव उपलब्ध नाहीत`
              : language === "hi"
                ? `${districtLabel} के लिए अभी मंडी भाव उपलब्ध नहीं हैं`
                : `No live market rates available for ${districtLabel} right now`}
          </p>
          {message && (
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">{message}</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {rates.map((r, i) => (
            <div
              key={`${r.market}-${r.commodity}-${r.arrival_date}-${i}`}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate">
                      {r.commodity}
                    </h3>
                    {r.is_demo && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-extrabold shrink-0">
                        DEMO
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin size={12} className="shrink-0" />
                    <span>{r.market}{r.variety ? ` · ${r.variety}` : ""}</span>
                  </p>
                </div>
                <span className="text-xs font-bold text-stone-500 dark:text-stone-400 shrink-0">
                  {r.arrival_date}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-center">
                <div className="bg-stone-50 dark:bg-stone-800/70 rounded-xl p-2">
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 block">
                    {language === "mr" ? "किमान" : language === "hi" ? "न्यूनतम" : "Min"}
                  </span>
                  <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                    {r.min_price !== null ? `₹${r.min_price}` : "—"}
                  </span>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/50 rounded-xl p-2">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
                    {language === "mr" ? "मॉडल दर" : language === "hi" ? "मॉडल" : "Modal"}
                  </span>
                  <span className="text-xs font-black text-emerald-800 dark:text-emerald-200">
                    {r.modal_price !== null ? `₹${r.modal_price}` : "—"}
                  </span>
                </div>
                <div className="bg-stone-50 dark:bg-stone-800/70 rounded-xl p-2">
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 block">
                    {language === "mr" ? "कमाल" : language === "hi" ? "अधिकतम" : "Max"}
                  </span>
                  <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                    {r.max_price !== null ? `₹${r.max_price}` : "—"}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
                <span>{r.unit || "₹/quintal"}</span>
                {r.modal_price !== null && (
                  <span>≈ ₹{(r.modal_price / 100).toFixed(2)}/kg</span>
                )}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
