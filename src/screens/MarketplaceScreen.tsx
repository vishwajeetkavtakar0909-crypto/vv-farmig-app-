import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  MapPin,
  Phone,
  MessageCircle,
  Navigation,
  Flag,
  Trash2,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  TrendingUp,
} from "lucide-react";
import { Language, translations } from "../translations";
import { getSafeImageUrl } from "../data/aiPhotoLibrary";
import {
  DEFAULT_DISTRICT,
  PRODUCT_CATEGORIES,
  getDistrictLabel,
  lookupMaharashtraArea,
  parsePriceUnit,
  type DistrictData,
} from "../data/locations";
import type { UserLocation } from "../hooks/useUserLocation";
import { apiFetch } from "../lib/api";
import { cachedGetJson, getCached, invalidateCacheByPrefix } from "../lib/cache";
import { useDebounce } from "../hooks/useDebounce";
import { callPhone, openWhatsApp, openMapsDirections, notifyUser } from "../lib/contact";
import { compressImageFile } from "../lib/imageUtils";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ErrorState, OfflineBannerInline } from "../components/StateViews";
import { DistrictEmptyState } from "../components/DistrictEmptyState";
import { ReportListingModal } from "../components/ReportBlockModal";
import { ChatModal } from "../components/ChatModal";

interface MandiRateBrief {
  commodity: string;
  market: string;
  modal_price: number | null;
  arrival_date: string;
}

export default function MarketplaceScreen({
  language,
  currentUser,
  onRequireAuth,
  globalSearch = "",
  userLocation = null,
  onOpenLocationModal,
  selectedDistrict = DEFAULT_DISTRICT,
  districts = [],
  onSelectDistrict,
  onOpenMandiRates,
}: {
  language: Language;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  globalSearch?: string;
  userLocation?: UserLocation | null;
  onOpenLocationModal?: () => void;
  selectedDistrict?: string;
  districts?: DistrictData[];
  onSelectDistrict?: (d: string) => void;
  onOpenMandiRates?: () => void;
}) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [mode, setMode] = useState<"browse" | "sell">("browse");
  const [items, setItems] = useState<any[]>([]);
  const [mandiRates, setMandiRates] = useState<MandiRateBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [pincode, setPincode] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const debouncedPincode = useDebounce(pincode, 300);
  const [category, setCategory] = useState("All");
  const [radius, setRadius] = useState("");
  const [chatItem, setChatItem] = useState<any>(null);
  const [reportTarget, setReportTarget] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [newItem, setNewItem] = useState({
    name: "",
    category: "Vegetables",
    price: "",
    quantity: "",
    location: "",
    district: selectedDistrict,
    sub_district: "",
    pincode: "",
    description: "",
    img: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const activeDistrictObj = districts.find(
    (d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()
  );
  const districtLabel = activeDistrictObj ? getDistrictLabel(activeDistrictObj, language) : selectedDistrict;

  useEffect(() => {
    setNewItem((prev) => ({
      ...prev,
      district: selectedDistrict,
      sub_district: "",
    }));
  }, [selectedDistrict]);

  const effectiveSearch = (debouncedSearch || globalSearch).trim();
  const reqIdRef = useRef(0);

  const fetchItems = useCallback(async (force = false) => {
    const reqId = ++reqIdRef.current;
    const qs = new URLSearchParams();
    if (selectedDistrict) qs.set("district", selectedDistrict);
    if (category !== "All") qs.set("category", category);
    if (debouncedPincode.trim()) qs.set("pincode", debouncedPincode.trim());
    if (effectiveSearch) qs.set("search", effectiveSearch);
    if (radius && userLocation) qs.set("radius", radius);
    if (userLocation) {
      qs.set("lat", String(userLocation.lat));
      qs.set("lng", String(userLocation.lng));
    }
    const url = `/api/marketplace?${qs.toString()}`;
    const cached = getCached<any[]>(url);
    if (cached && Array.isArray(cached.data)) {
      setItems(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await cachedGetJson<any[]>(url, { force });
      if (reqId !== reqIdRef.current) return;
      setItems(Array.isArray(data) ? data : []);
    } catch {
      if (reqId !== reqIdRef.current) return;
      if (!cached) {
        setError(
          language === "mr"
            ? "बाजारपेठ लोड झाली नाही. कृपया पुन्हा प्रयत्न करा."
            : language === "hi"
              ? "बाज़ार लोड नहीं हो सका। कृपया पुनः प्रयास करें।"
              : "Failed to load marketplace listings."
        );
      }
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [selectedDistrict, category, debouncedPincode, effectiveSearch, radius, userLocation, language]);

  useEffect(() => {
    fetchItems(false);
  }, [fetchItems]);

  // Load cached official Agmarknet rates using the shared cache key with MarketRatesScreen
  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      district: selectedDistrict,
      state: "Maharashtra",
    });
    const url = `/api/mandi-rates?${qs.toString()}`;
    const cached = getCached<any>(url);
    if (cached && Array.isArray(cached.data?.rates)) {
      setMandiRates(cached.data.rates);
      if (cached.isFresh) return;
    }
    cachedGetJson<any>(url, { ttlMs: 5 * 60 * 1000 })
      .then((data) => {
        if (active && Array.isArray(data?.rates)) {
          setMandiRates(data.rates);
        } else if (active) {
          setMandiRates([]);
        }
      })
      .catch(() => {
        if (active && !cached) setMandiRates([]);
      });
    return () => {
      active = false;
    };
  }, [selectedDistrict]);

  const matchMandiComparison = (item: any): { text: string; deltaText: string } | null => {
    if (!mandiRates.length) return null;
    const itemName = String(item.name || "").toLowerCase();
    const match = mandiRates.find((r) => {
      const c = String(r.commodity || "").toLowerCase();
      return c && r.modal_price !== null && (itemName.includes(c) || c.includes(itemName.split(" ")[0]));
    });
    if (!match || match.modal_price === null) return null;
    const parsed = parsePriceUnit(item.price);
    const modalPerQuintal = match.modal_price;
    const modalPerKg = modalPerQuintal / 100;
    let deltaText = "";
    if (parsed.perQuintal !== null && modalPerQuintal > 0) {
      const pct = Math.round(((parsed.perQuintal - modalPerQuintal) / modalPerQuintal) * 100);
      deltaText = pct === 0 ? "0%" : pct > 0 ? `+${pct}%` : `${pct}%`;
    }
    return {
      text: `${match.market}: ₹${modalPerQuintal}/q (₹${modalPerKg.toFixed(1)}/kg)`,
      deltaText,
    };
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800);
      setNewItem((prev) => ({ ...prev, img: compressed }));
    } catch (err: any) {
      notifyUser(err?.message || "Could not compress photo.");
    } finally {
      e.target.value = "";
    }
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth?.(
        language === "mr"
          ? "उत्पादन विकण्यासाठी लॉग इन करा"
          : language === "hi"
            ? "उत्पाद बेचने के लिए साइन इन करें"
            : "Sign in to post a listing"
      );
      return;
    }
    setSubmitting(true);
    try {
      const chosenDistrict = newItem.district || selectedDistrict || DEFAULT_DISTRICT;
      const areaMatch = lookupMaharashtraArea(
        {
          pincode: newItem.pincode || userLocation?.pincode,
          district: chosenDistrict,
          sub_district: newItem.sub_district || userLocation?.sub_district,
        },
        districts
      );
      const payload = {
        ...newItem,
        district: chosenDistrict,
        sub_district: newItem.sub_district || areaMatch?.sub_district || "",
        pincode: newItem.pincode || areaMatch?.pincode || "",
        location_lat: areaMatch?.lat ?? userLocation?.lat ?? null,
        location_lng: areaMatch?.lng ?? userLocation?.lng ?? null,
      };
      const res = await apiFetch("/api/marketplace", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.id) {
        notifyUser(
          language === "mr"
            ? "जाहिरात प्रसिद्ध झाली!"
            : language === "hi"
              ? "उत्पाद पोस्ट किया गया!"
              : "Listing published!"
        );
        setNewItem({
          name: "",
          category: "Vegetables",
          price: "",
          quantity: "",
          location: "",
          district: selectedDistrict,
          sub_district: "",
          pincode: "",
          description: "",
          img: "",
        });
        invalidateCacheByPrefix("/api/marketplace");
        setMode("browse");
        fetchItems(true);
      } else {
        notifyUser(data.message || "Could not publish listing.");
      }
    } catch {
      notifyUser("Network error. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOwn = async (id: string) => {
    try {
      const res = await apiFetch(`/api/marketplace/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        invalidateCacheByPrefix("/api/marketplace");
        setItems((prev) => prev.filter((x) => x.id !== id));
        notifyUser("Listing deleted.");
      } else {
        const d = await res.json().catch(() => ({}));
        notifyUser(d.message || "Could not delete listing.");
      }
    } catch {
      notifyUser("Network error.");
    }
  };

  const catLabel = (catId: string) => {
    const c = PRODUCT_CATEGORIES.find((x) => x.id === catId);
    if (!c) return catId;
    return language === "mr" ? c.mr : language === "hi" ? c.hi : c.en;
  };

  const sellDistrictObj = districts.find((d) => d.name === newItem.district);

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-4">
      {!isOnline && <OfflineBannerInline language={language} onRetry={fetchItems} />}

      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
              {t.marketTitle} · {districtLabel}
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">{t.marketSubtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            {onOpenMandiRates && (
              <button
                type="button"
                onClick={onOpenMandiRates}
                className="min-h-[44px] px-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <TrendingUp size={15} />
                <span>{language === "mr" ? "बाजारभाव" : language === "hi" ? "मंडी भाव" : "Mandi Rates"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode("browse")}
              className={`min-h-[44px] px-4 rounded-2xl text-xs font-bold cursor-pointer ${
                mode === "browse" ? "bg-primary text-white" : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
              }`}
            >
              {t.browseMarket}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth?.(
                    language === "mr"
                      ? "उत्पादन जोडण्यासाठी लॉग इन करा"
                      : language === "hi"
                        ? "उत्पाद जोड़ने के लिए साइन इन करें"
                        : "Sign in to sell produce"
                  );
                  return;
                }
                setMode("sell");
              }}
              className={`min-h-[44px] px-4 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                mode === "sell" ? "bg-orange-500 text-white" : "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300"
              }`}
            >
              <Plus size={15} /> {t.listCropFruit}
            </button>
          </div>
        </div>

        {mode === "browse" && (
          <div className="space-y-2.5">
            {/* All 11 product category pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategory("All")}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border ${
                  category === "All"
                    ? "bg-primary text-white border-primary"
                    : "bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700"
                }`}
              >
                {t.allCategories}
              </button>
              {PRODUCT_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border ${
                    category === c.id
                      ? "bg-primary text-white border-primary"
                      : "bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700"
                  }`}
                >
                  {language === "mr" ? c.mr : language === "hi" ? c.hi : c.en}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchProducePlaceholder}
                className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs lg:col-span-2"
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                placeholder={t.pincodePlaceholder}
                className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenLocationModal?.()}
                className="min-h-[44px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Navigation size={14} />
                <span>{userLocation ? userLocation.label : t.nearMe}</span>
              </button>
              {["", "5", "10", "25", "50"].map((km) => (
                <button
                  key={km || "all"}
                  type="button"
                  onClick={() => {
                    if (km && !userLocation) {
                      onOpenLocationModal?.();
                      return;
                    }
                    setRadius(km);
                  }}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-bold cursor-pointer border ${
                    radius === km
                      ? "bg-primary text-white border-primary"
                      : "bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700"
                  }`}
                >
                  {km ? `${km} km` : t.anyDistance}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {mode === "sell" ? (
        <form onSubmit={handlePost} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 space-y-3 shadow-sm max-w-2xl">
          <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{t.postProductAd}</h3>
          <input required value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} placeholder="Product name (e.g. Organic Wheat, Onions)" className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {language === "mr" ? c.mr : language === "hi" ? c.hi : c.en}
                </option>
              ))}
            </select>
            <input required value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: e.target.value })} placeholder="Price (e.g. ₹2,200/quintal)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input required value={newItem.quantity} onChange={(e) => setNewItem({ ...newItem, quantity: e.target.value })} placeholder="Quantity (e.g. 20 q)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={newItem.district}
              onChange={(e) => setNewItem({ ...newItem, district: e.target.value, sub_district: "" })}
              className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            >
              {districts.map((d) => (
                <option key={d.name} value={d.name}>{getDistrictLabel(d, language)}</option>
              ))}
            </select>
            <select
              value={newItem.sub_district}
              onChange={(e) => {
                const tVal = e.target.value;
                const sub = sellDistrictObj?.subDistricts.find((s) => s.name === tVal);
                setNewItem({ ...newItem, sub_district: tVal, pincode: sub?.pincode || newItem.pincode });
              }}
              className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            >
              <option value="">-- Taluka --</option>
              {(sellDistrictObj?.subDistricts || []).map((s) => (
                <option key={s.name} value={s.name}>{s.name} ({s.pincode})</option>
              ))}
            </select>
            <input value={newItem.location} onChange={(e) => setNewItem({ ...newItem, location: e.target.value })} placeholder="Village / Market Yard" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input maxLength={6} value={newItem.pincode} onChange={(e) => setNewItem({ ...newItem, pincode: e.target.value.replace(/\D/g, "") })} placeholder="Pincode" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          </div>
          <textarea rows={3} value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} placeholder="Description" className="w-full bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl p-3 text-xs" />
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            <button type="button" onClick={() => fileRef.current?.click()} className="min-h-[44px] px-4 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
              <ImageIcon size={15} /> {t.uploadPhoto} (≤800px)
            </button>
            {newItem.img && <img src={newItem.img} alt="Preview" className="w-12 h-12 rounded-xl object-cover border border-stone-200 dark:border-stone-700" />}
          </div>
          <button type="submit" disabled={submitting} className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-60">
            {submitting ? "..." : t.submit}
          </button>
        </form>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-72 rounded-3xl bg-stone-200 dark:bg-stone-800" />
          ))}
        </div>
      ) : error ? (
        <ErrorState language={language} message={error} onRetry={fetchItems} />
      ) : items.length === 0 ? (
        <DistrictEmptyState
          district={selectedDistrict}
          districts={districts}
          language={language}
          onSelectDistrict={(d) => onSelectDistrict?.(d)}
          onAddFirst={() => {
            if (!currentUser) {
              onRequireAuth?.("Sign in to add the first listing");
              return;
            }
            setMode("sell");
          }}
          addButtonLabel={language === "mr" ? "पहिले उत्पादन जोडा" : language === "hi" ? "पहला उत्पाद जोड़ें" : "Add the first one"}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const isDemo = Number(item.is_demo) === 1;
            const isVerified = !isDemo && Number(item.is_verified) === 1;
            const isOwner = Boolean(currentUser?.id && item.owner_id === currentUser.id);
            const cmp = matchMandiComparison(item);
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl overflow-hidden shadow-sm flex flex-col"
              >
                <div className="relative h-44 bg-stone-200 dark:bg-stone-800">
                  <img
                    src={getSafeImageUrl(item.img, item.category, item.name)}
                    alt={item.name}
                    width={400}
                    height={260}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = getSafeImageUrl(undefined, item.category, item.name);
                    }}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                    {isDemo ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-stone-950 text-xs font-extrabold">DEMO</span>
                    ) : isVerified ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> {t.verifiedFarmer}
                      </span>
                    ) : null}
                    <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-xs font-semibold">
                      {catLabel(item.category)}
                    </span>
                  </div>
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={() => (isOwner ? handleDeleteOwn(item.id) : setReportTarget(item))}
                      aria-label={isOwner ? "Delete listing" : "Report listing"}
                      className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
                    >
                      {isOwner ? <Trash2 size={16} /> : <Flag size={16} />}
                    </button>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">{item.name}</h3>
                    <span className="text-xs font-extrabold text-primary dark:text-emerald-400 shrink-0 tabular-nums">{item.price}</span>
                  </div>
                  {cmp && (
                    <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 rounded-lg px-2 py-1">
                      {language === "mr" ? "मंडी दर:" : language === "hi" ? "मंडी भाव:" : "Mandi modal:"} {cmp.text}
                      {cmp.deltaText ? ` (${cmp.deltaText})` : ""}
                    </p>
                  )}
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    {t.quantityLabel}: <strong className="text-stone-800 dark:text-stone-200">{item.quantity}</strong> · {t.sellerLabel}: {item.seller}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-1">
                    <MapPin size={13} className="text-orange-500 shrink-0" />
                    <span className="truncate">{item.sub_district ? `${item.sub_district}, ${item.district}` : item.location || "-"}</span>
                    <span className="ml-auto font-bold tabular-nums shrink-0">
                      {typeof item.distance === "number"
                        ? language === "mr" || language === "hi"
                          ? `${item.distance} किमी`
                          : `${item.distance} km away`
                        : language === "mr"
                          ? "अंतर अज्ञात"
                          : language === "hi"
                            ? "दूरी अज्ञात"
                            : "Distance unknown"}
                    </span>
                  </p>

                  {isDemo && (
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{t.demoContactDisabled}</p>
                  )}

                  <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
                    <button
                      type="button"
                      disabled={isDemo}
                      onClick={() => callPhone(item.phone)}
                      className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Phone size={14} /> {t.call}
                    </button>
                    <button
                      type="button"
                      disabled={isDemo}
                      onClick={() => openWhatsApp(item.phone, `Hello, I saw ${item.name} on VV Farming.`)}
                      className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <MessageCircle size={14} /> {t.whatsapp}
                    </button>
                    <button
                      type="button"
                      disabled={isDemo}
                      onClick={() => {
                        if (!currentUser) {
                          onRequireAuth?.("Sign in to chat privately with the seller");
                          return;
                        }
                        setChatItem(item);
                      }}
                      className="min-h-[44px] rounded-xl bg-primary/10 dark:bg-emerald-950/50 text-primary dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <MessageCircle size={14} /> {t.chat}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMapsDirections(item.location_lat, item.location_lng, item.google_maps_url || item.location)}
                      className="min-h-[44px] rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ExternalLink size={14} /> {t.map}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {chatItem && currentUser && (
        <ChatModal item={chatItem} currentUser={currentUser} onClose={() => setChatItem(null)} language={language} />
      )}

      <ReportListingModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType="marketplace"
        targetId={reportTarget?.id || ""}
        targetName={reportTarget?.name || ""}
        ownerId={reportTarget?.owner_id || undefined}
        language={language}
        isSignedIn={Boolean(currentUser)}
        onRequireAuth={onRequireAuth}
        onBlocked={() => {
          invalidateCacheByPrefix("/api/marketplace");
          fetchItems(true);
        }}
      />
    </div>
  );
}
