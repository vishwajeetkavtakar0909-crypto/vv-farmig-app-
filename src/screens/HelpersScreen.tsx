import React, { useState, useEffect, useCallback } from "react";
import { Users, MapPin, Phone, MessageCircle, Star, X, Plus, Trash2 } from "lucide-react";
import { Language, translations } from "../translations";
import { callPhone, openWhatsApp, notifyUser } from "../lib/contact";
import { apiFetch } from "../lib/api";
import { cachedGetJson, getCached, invalidateCacheByPrefix } from "../lib/cache";
import { useDebounce } from "../hooks/useDebounce";
import { DEFAULT_DISTRICT, getDistrictLabel, type DistrictData } from "../data/locations";
import type { UserLocation } from "../hooks/useUserLocation";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { OfflineBannerInline, ErrorState } from "../components/StateViews";
import { DistrictEmptyState } from "../components/DistrictEmptyState";

export default function HelpersScreen({
  language,
  globalSearch = "",
  selectedDistrict = DEFAULT_DISTRICT,
  districts = [],
  onSelectDistrict,
  currentUser,
  onRequireAuth,
  userLocation = null,
}: {
  language: Language;
  globalSearch?: string;
  selectedDistrict?: string;
  districts?: DistrictData[];
  onSelectDistrict?: (d: string) => void;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  userLocation?: UserLocation | null;
}) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [helpers, setHelpers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [selected, setSelected] = useState<any | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: "",
    skill: "",
    district: selectedDistrict,
    sub_district: "",
    wage: "₹450/day",
    exp: "",
    phone: "",
    status: "Available",
  });

  const activeDistrictObj = districts.find(
    (d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()
  );
  const districtLabel = activeDistrictObj ? getDistrictLabel(activeDistrictObj, language) : selectedDistrict;

  useEffect(() => {
    setForm((prev) => ({ ...prev, district: selectedDistrict, sub_district: "" }));
  }, [selectedDistrict]);

  const effectiveSearch = (debouncedSearch || globalSearch).trim();
  const reqIdRef = React.useRef(0);

  const loadHelpers = useCallback(async (force = false) => {
    const reqId = ++reqIdRef.current;
    const qs = new URLSearchParams();
    if (selectedDistrict) qs.set("district", selectedDistrict);
    if (effectiveSearch) qs.set("search", effectiveSearch);
    if (userLocation) {
      qs.set("lat", String(userLocation.lat));
      qs.set("lng", String(userLocation.lng));
    }
    const url = `/api/helpers?${qs.toString()}`;
    const cached = getCached<any[]>(url);
    if (cached && Array.isArray(cached.data)) {
      setHelpers(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await cachedGetJson<any[]>(url, { force });
      if (reqId !== reqIdRef.current) return;
      setHelpers(Array.isArray(data) ? data : []);
    } catch {
      if (reqId !== reqIdRef.current) return;
      if (!cached) {
        setError(
          language === "mr"
            ? "मदतनीस यादी लोड झाली नाही."
            : language === "hi"
              ? "मददगार सूची लोड नहीं हो सकी।"
              : "Could not load helpers."
        );
      }
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [selectedDistrict, effectiveSearch, userLocation, language]);

  useEffect(() => {
    loadHelpers(false);
  }, [loadHelpers]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth?.(
        language === "mr"
          ? "मदतनीस नोंदवण्यासाठी लॉग इन करा"
          : language === "hi"
            ? "मददगार जोड़ने के लिए साइन इन करें"
            : "Sign in to register a helper or labor team"
      );
      return;
    }
    try {
      const dObj = districts.find((d) => d.name === form.district);
      const subObj = dObj?.subDistricts.find((s) => s.name === form.sub_district);
      const res = await apiFetch("/api/helpers", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          location_lat: subObj?.lat ?? userLocation?.lat ?? dObj?.lat ?? null,
          location_lng: subObj?.lng ?? userLocation?.lng ?? dObj?.lng ?? null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.id) {
        notifyUser(
          language === "mr" ? "मदतनीस नोंदवला!" : language === "hi" ? "मददगार जोड़ा गया!" : "Helper added!"
        );
        setShowAdd(false);
        setForm({
          name: "",
          skill: "",
          district: selectedDistrict,
          sub_district: "",
          wage: "₹450/day",
          exp: "",
          phone: "",
          status: "Available",
        });
        invalidateCacheByPrefix("/api/helpers");
        loadHelpers(true);
      } else {
        notifyUser(data.message || "Could not add helper.");
      }
    } catch {
      notifyUser("Network error.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/helpers/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        invalidateCacheByPrefix("/api/helpers");
        setHelpers((prev) => prev.filter((h) => h.id !== id));
        notifyUser(language === "mr" ? "नोंद हटवली." : language === "hi" ? "हटाया गया।" : "Helper removed.");
      }
    } catch {
      notifyUser("Network error.");
    }
  };

  const formDistrictObj = districts.find((d) => d.name === form.district);

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-4">
      {!isOnline && <OfflineBannerInline language={language} onRetry={loadHelpers} />}

      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Users size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                {t.findFarmLabor} · {districtLabel}
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {language === "mr"
                  ? "अनुभवी शेतमजूर आणि पथके"
                  : language === "hi"
                    ? "अनुभवी खेत मजदूर और दल"
                    : "Local skilled farm workers & harvesting teams"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth?.(
                  language === "mr"
                    ? "मदतनीस नोंदवण्यासाठी लॉग इन करा"
                    : language === "hi"
                      ? "मददगार जोड़ने के लिए साइन इन करें"
                      : "Sign in to register a helper team"
                );
                return;
              }
              setShowAdd((v) => !v);
            }}
            className="min-h-[44px] px-4 rounded-2xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus size={15} />
            <span>{showAdd ? t.cancel : language === "mr" ? "मदतनीस जोडा" : language === "hi" ? "मददगार जोड़ें" : "Add Helper"}</span>
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            language === "mr"
              ? "नाव, काम किंवा गाव शोधा..."
              : language === "hi"
                ? "नाम, काम या गाँव खोजें..."
                : "Search name, skill, or village..."
          }
          className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-2xl px-3.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 space-y-3 max-w-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name or Team Name" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input required value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })} placeholder="Skill (e.g. Harvesting, Spraying)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <select value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value, sub_district: "" })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              {districts.map((d) => (
                <option key={d.name} value={d.name}>{getDistrictLabel(d, language)}</option>
              ))}
            </select>
            <select value={form.sub_district} onChange={(e) => setForm({ ...form, sub_district: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              <option value="">-- Taluka --</option>
              {(formDistrictObj?.subDistricts || []).map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
            <input required value={form.wage} onChange={(e) => setForm({ ...form, wage: e.target.value })} placeholder="Daily wage (e.g. ₹450/day)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input value={form.exp} onChange={(e) => setForm({ ...form, exp: e.target.value })} placeholder="Experience (e.g. 5 yrs)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} placeholder="10-digit Mobile" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              <option value="Available">Available</option>
              <option value="Busy">Busy</option>
            </select>
          </div>
          <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer">
            {t.save}
          </button>
        </form>
      )}

      {!loading && !error && helpers.some((h) => Number(h.is_demo) === 1 || String(h.phone || "").startsWith("DEMO")) && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl px-4 py-3 text-xs text-amber-900 dark:text-amber-200 font-semibold">
          {language === "mr"
            ? "नमुना (DEMO) मजूर गट दाखवत आहोत. DEMO गटांसाठी कॉल व WhatsApp बंद आहेत."
            : language === "hi"
              ? "डेमो (DEMO) मजदूर दल दिखाए जा रहे हैं। DEMO दलों के लिए कॉल और WhatsApp बंद हैं।"
              : "Showing clearly labeled DEMO worker group previews. Call and WhatsApp are disabled on DEMO records."}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 rounded-3xl bg-stone-200 dark:bg-stone-800" />
          ))}
        </div>
      ) : error ? (
        <ErrorState language={language} message={error} onRetry={loadHelpers} />
      ) : helpers.length === 0 ? (
        <DistrictEmptyState
          district={selectedDistrict}
          districts={districts}
          language={language}
          onSelectDistrict={(d) => onSelectDistrict?.(d)}
          onAddFirst={() => {
            if (!currentUser) {
              onRequireAuth?.("Sign in to register the first helper");
              return;
            }
            setShowAdd(true);
          }}
          addButtonLabel={language === "mr" ? "पहिला मदतनीस जोडा" : language === "hi" ? "पहला मददगार जोड़ें" : "Add the first one"}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {helpers.map((h) => {
            const isDemo = Number(h.is_demo) === 1 || String(h.phone || "").startsWith("DEMO");
            const isOwner = Boolean(currentUser?.id && h.owner_id === currentUser.id);
            const locText = [h.village, h.sub_district, h.district].filter(Boolean).join(", ") || h.location || "-";
            const workList: string[] = Array.isArray(h.work_types)
              ? h.work_types
              : typeof h.skill === "string" && h.skill.trim()
                ? h.skill.split(",").map((s: string) => s.trim()).filter(Boolean)
                : [];
            const wageText = h.daily_cost || h.wage || "—";
            const expText = h.experience || h.exp || "";
            const teamSize = Number(h.team_size) || 1;
            const isBusy = String(h.status || "").toLowerCase() === "busy";
            return (
              <div
                key={h.id}
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{h.name}</h3>
                      {isDemo && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-extrabold">DEMO</span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isBusy
                            ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                            : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {isBusy
                          ? language === "mr" ? "व्यस्त" : language === "hi" ? "व्यस्त" : "Busy"
                          : language === "mr" ? "उपलब्ध" : language === "hi" ? "उपलब्ध" : "Available"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-300">
                        <Users size={13} />
                        {teamSize} {language === "mr" ? "कामगार" : language === "hi" ? "मजदूर" : teamSize === 1 ? "worker" : "workers"}
                      </span>
                      {expText && <span>· {expText}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {h.rating ? (
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 tabular-nums">
                        <Star size={12} className="fill-current" /> {h.rating}
                      </span>
                    ) : null}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => handleDelete(h.id)}
                        aria-label="Delete helper"
                        className="min-w-[36px] min-h-[36px] rounded-full bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {workList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {workList.slice(0, 4).map((w) => (
                      <span
                        key={w}
                        className="px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-[11px] font-semibold"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                )}

                {h.description && (
                  <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">{h.description}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
                  <span className="flex items-center gap-1 min-w-0">
                    <MapPin size={14} className="text-orange-500 shrink-0" />
                    <span className="truncate">{locText}</span>
                    {typeof h.distance === "number" ? ` · ${h.distance} km` : ""}
                  </span>
                  <span className="font-extrabold text-primary dark:text-emerald-400 tabular-nums shrink-0">{wageText}</span>
                </div>

                {isDemo && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{t.demoContactDisabled}</p>}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isDemo}
                    onClick={() => callPhone(h.phone)}
                    className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Phone size={14} /> {t.call}
                  </button>
                  <button
                    type="button"
                    disabled={isDemo}
                    onClick={() => openWhatsApp(h.phone, `Hello ${h.name}, I need farm labor help via VV Farming.`)}
                    className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <MessageCircle size={14} /> WA
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(h)}
                    className="min-h-[44px] rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
                  >
                    {t.details}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (() => {
        const isDemoSel = Number(selected.is_demo) === 1 || String(selected.phone || "").startsWith("DEMO");
        const workList: string[] = Array.isArray(selected.work_types)
          ? selected.work_types
          : typeof selected.skill === "string" && selected.skill.trim()
            ? [selected.skill]
            : [];
        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
            <div className="w-full max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 truncate">{selected.name}</h3>
                  {isDemoSel && <span className="px-2 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-extrabold shrink-0">DEMO</span>}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 dark:text-stone-400 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="space-y-2 text-xs text-stone-700 dark:text-stone-300">
                <p><strong>{language === "mr" ? "गट संख्या:" : language === "hi" ? "दल संख्या:" : "Team size:"}</strong> {Number(selected.team_size) || 1} {language === "mr" ? "कामगार" : language === "hi" ? "मजदूर" : "workers"}</p>
                <p><strong>{t.role}:</strong> {workList.join(", ") || "—"}</p>
                <p><strong>{t.location}:</strong> {[selected.village, selected.sub_district, selected.district].filter(Boolean).join(", ") || selected.location}</p>
                <p><strong>{t.dailyWage}:</strong> {selected.daily_cost || selected.wage || "—"}</p>
                <p><strong>{t.experience}:</strong> {selected.experience || selected.exp || "—"}</p>
                {selected.description && <p className="text-stone-600 dark:text-stone-400">{selected.description}</p>}
                {isDemoSel && <p className="font-semibold text-amber-700 dark:text-amber-300">{t.demoContactDisabled}</p>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isDemoSel}
                  onClick={() => callPhone(selected.phone)}
                  className="min-h-[44px] rounded-2xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-extrabold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  {t.callNow}
                </button>
                <button
                  type="button"
                  disabled={isDemoSel}
                  onClick={() => openWhatsApp(selected.phone, `Hello ${selected.name}, I need farm help.`)}
                  className="min-h-[44px] rounded-2xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  {t.whatsapp}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
