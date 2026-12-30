import React, { useState, useEffect, useCallback } from "react";
import {
  Sprout,
  Truck,
  Users,
  Handshake,
  ShoppingBag,
  Calendar,
  TrendingUp,
  MapPin,
  Phone,
  MessageCircle,
  CheckCircle2,
  ExternalLink,
  Plus,
  X,
} from "lucide-react";
import { Language, translations } from "../translations";
import { WeatherAdsCarousel } from "../components/WeatherAdsCarousel";
import { WeatherForecastStrip } from "../components/WeatherForecastStrip";
import { getSafeImageUrl } from "../data/aiPhotoLibrary";
import type { UserLocation } from "../hooks/useUserLocation";
import { cachedGetJson, getCached } from "../lib/cache";
import { openWhatsApp, callPhone, openMapsDirections } from "../lib/contact";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ErrorState, OfflineBannerInline, EmptyState } from "../components/StateViews";
import { getDistrictLabel, type DistrictData } from "../data/locations";
import { Tag } from "lucide-react";

export type AppTab =
  | "dashboard"
  | "farm"
  | "machines"
  | "helpers"
  | "partnerships"
  | "ai"
  | "profile"
  | "marketplace"
  | "mandi"
  | "offers"
  | "admin"
  | "demo";

export default function DashboardScreen({
  language,
  onAction,
  weather,
  weatherLoading,
  weatherError,
  onRetryWeather,
  userLocation,
  onOpenLocationModal,
  currentUser,
  onRequireAuth,
  globalSearch,
  selectedDistrict = "Pune",
  districts = [],
  onSelectDistrict,
  districtListingCount,
  isActive = true,
}: {
  language: Language;
  onAction: (tab: AppTab) => void;
  weather: any;
  weatherLoading?: boolean;
  weatherError?: string | null;
  onRetryWeather?: () => void;
  userLocation?: UserLocation | null;
  onOpenLocationModal?: () => void;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  globalSearch?: string;
  selectedDistrict?: string;
  districts?: DistrictData[];
  onSelectDistrict?: (d: string) => void;
  districtListingCount?: number;
  isActive?: boolean;
}) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [tasks, setTasks] = useState([
    { id: "1", title: "Fertilizer Application (खत फवारणी)", date: "2026-03-05", completed: false, note: "NPK 19:19:19" },
    { id: "2", title: "Irrigation Check (सिंचन तपासणी)", date: "2026-03-08", completed: false, note: "Check pump & drip lines" },
    { id: "3", title: "Weeding (तण काढणी)", date: "2026-03-02", completed: true, note: "Completed" },
  ]);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTask, setNewTask] = useState({ title: "", date: "", note: "" });
  const [nearbyItems, setNearbyItems] = useState<any[]>([]);
  const [loadingNearby, setLoadingNearby] = useState(true);
  const [nearbyError, setNearbyError] = useState<string | null>(null);

  const reqIdRef = React.useRef(0);

  const loadNearby = useCallback(async (force = false) => {
    const reqId = ++reqIdRef.current;
    const qs = new URLSearchParams();
    if (selectedDistrict) qs.set("district", selectedDistrict);
    if (globalSearch?.trim()) qs.set("search", globalSearch.trim());
    if (userLocation) {
      qs.set("lat", String(userLocation.lat));
      qs.set("lng", String(userLocation.lng));
    }
    const q = qs.toString() ? `?${qs.toString()}` : "";
    const url = `/api/marketplace${q}`;
    const cached = getCached<any[]>(url);
    if (cached && Array.isArray(cached.data)) {
      setNearbyItems(cached.data.slice(0, 6));
      setLoadingNearby(false);
    } else {
      setLoadingNearby(true);
    }
    setNearbyError(null);
    try {
      const data = await cachedGetJson<any[]>(url, { force });
      if (reqId !== reqIdRef.current) return;
      setNearbyItems(Array.isArray(data) ? data.slice(0, 6) : []);
    } catch {
      if (reqId !== reqIdRef.current) return;
      if (!cached) {
        setNearbyError(
          language === "mr"
            ? "जवळची उत्पादने लोड झाली नाहीत."
            : language === "hi"
              ? "पास के उत्पाद लोड नहीं हो सके।"
              : "Could not load nearby farm produce."
        );
      }
    } finally {
      if (reqId === reqIdRef.current) setLoadingNearby(false);
    }
  }, [globalSearch, language, userLocation, selectedDistrict]);

  useEffect(() => {
    loadNearby(false);
  }, [loadNearby]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    setTasks((prev) => [{ id: String(Date.now()), ...newTask, completed: false }, ...prev]);
    setNewTask({ title: "", date: "", note: "" });
    setIsAddingTask(false);
  };

  const toggleTask = (id: string) => {
    setTasks((prev) => prev.map((tk) => (tk.id === id ? { ...tk, completed: !tk.completed } : tk)));
  };

  const filteredTasks = globalSearch?.trim()
    ? tasks.filter((tk) => tk.title.toLowerCase().includes(globalSearch.toLowerCase()))
    : tasks;

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-4">
      {!isOnline && <OfflineBannerInline language={language} onRetry={loadNearby} />}

      {/* Weather + Company Product Ads Carousel */}
      <WeatherAdsCarousel
        weather={weather}
        weatherLoading={weatherLoading}
        weatherError={weatherError}
        onSetLocation={onOpenLocationModal}
        onRetryWeather={onRetryWeather}
        language={language}
        currentUser={currentUser}
        onRequireAuth={onRequireAuth}
        selectedDistrict={selectedDistrict}
        onOpenOffers={() => onAction("offers")}
        isActive={isActive}
      />

      {/* Live 5-Day Weather Forecast & Rain Alerts */}
      <WeatherForecastStrip
        weather={weather}
        weatherLoading={weatherLoading}
        weatherError={weatherError}
        language={language}
        onSetLocation={() => onOpenLocationModal?.()}
        onRetry={() => onRetryWeather?.()}
      />

      {/* Key Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 mb-2">
            <Sprout size={20} />
            <span className="text-xs font-bold">+2</span>
          </div>
          <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">{t.activeCrops}</p>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">4</p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-orange-600 dark:text-orange-400 mb-2">
            <Calendar size={20} />
            <span className="text-xs font-bold tabular-nums">{tasks.filter((x) => !x.completed).length}</span>
          </div>
          <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">{t.upcomingTasks}</p>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {tasks.filter((x) => !x.completed).length}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAction("marketplace")}
          className="col-span-2 sm:col-span-1 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
            <TrendingUp size={20} />
            <span className="text-xs font-bold">
              {(() => {
                const obj = districts.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase());
                return obj ? getDistrictLabel(obj, language) : selectedDistrict;
              })()}
            </span>
          </div>
          <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">
            {language === "mr" ? "जिल्ह्यातील याद्या" : language === "hi" ? "ज़िले में सूचियाँ" : "District Listings"}
          </p>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {typeof districtListingCount === "number" ? districtListingCount : nearbyItems.length}
          </p>
        </button>
      </div>

      {/* Quick Actions */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{t.quickActions}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { tab: "machines" as AppTab, label: t.rentTractor, icon: Truck, cls: "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-900/50" },
            { tab: "marketplace" as AppTab, label: t.farmProducts, icon: ShoppingBag, cls: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50" },
            { tab: "mandi" as AppTab, label: language === "mr" ? "बाजारभाव" : language === "hi" ? "मंडी भाव" : "Market Rates", icon: TrendingUp, cls: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-900/50" },
            { tab: "offers" as AppTab, label: language === "mr" ? "ऑफर्स" : language === "hi" ? "ऑफ़र" : "Offers", icon: Tag, cls: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/50" },
            { tab: "helpers" as AppTab, label: t.hireLabor, icon: Users, cls: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/50" },
            { tab: "partnerships" as AppTab, label: t.partnerUp, icon: Handshake, cls: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-900/50" },
          ].map((a) => (
            <button
              key={a.tab}
              type="button"
              onClick={() => onAction(a.tab)}
              className={`min-h-[56px] p-3 rounded-2xl border flex items-center gap-2 text-left text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer ${a.cls}`}
            >
              <a.icon size={18} className="shrink-0" />
              <span className="leading-tight">{a.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Nearby Marketplace Produce */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{t.farmProducts}</h2>
          <button
            type="button"
            onClick={() => onAction("marketplace")}
            className="min-h-[44px] px-3 text-xs font-bold text-primary dark:text-emerald-400 cursor-pointer"
          >
            {t.viewAll} →
          </button>
        </div>

        {loadingNearby ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-52 rounded-2xl bg-stone-200 dark:bg-stone-800" />
            ))}
          </div>
        ) : nearbyError ? (
          <ErrorState language={language} message={nearbyError} onRetry={loadNearby} />
        ) : nearbyItems.length === 0 ? (
          <EmptyState
            language={language}
            title={t.noItemsFound}
            hint={t.noItemsHint}
            onAction={() => onAction("marketplace")}
            actionLabel={t.browseMarket}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {nearbyItems.map((item) => {
              const isDemo = Number(item.is_demo) === 1;
              const isVerified = !isDemo && Number(item.is_verified) === 1;
              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="relative h-36 bg-stone-200 dark:bg-stone-800">
                    <img
                      src={getSafeImageUrl(item.img, item.category, item.name)}
                      alt={item.name}
                      width={400}
                      height={240}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = getSafeImageUrl(undefined, item.category, item.name);
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2 flex gap-1.5">
                      {isDemo ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-stone-950 text-xs font-extrabold">
                          DEMO
                        </span>
                      ) : isVerified ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1">
                          <CheckCircle2 size={12} /> {t.verifiedFarmer}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">
                        {item.name}
                      </h3>
                      <span className="text-xs font-extrabold text-primary dark:text-emerald-400 shrink-0 tabular-nums">
                        {item.price}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-1 truncate">
                      <MapPin size={13} className="shrink-0 text-orange-500" />
                      <span>{item.sub_district || item.location || "-"}</span>
                      <span className="ml-auto font-bold tabular-nums shrink-0">
                        {typeof item.distance === "number"
                          ? language === "mr"
                            ? `${item.distance} किमी`
                            : language === "hi"
                              ? `${item.distance} किमी`
                              : `${item.distance} km away`
                          : language === "mr"
                            ? "अंतर अज्ञात"
                            : language === "hi"
                              ? "दूरी अज्ञात"
                              : "Distance unknown"}
                      </span>
                    </p>
                    <div className="mt-auto grid grid-cols-3 gap-1.5 pt-2">
                      <button
                        type="button"
                        disabled={isDemo}
                        onClick={() => callPhone(item.phone)}
                        className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Phone size={14} /> {t.call}
                      </button>
                      <button
                        type="button"
                        disabled={isDemo}
                        onClick={() => openWhatsApp(item.phone, `Hello, I saw ${item.name} on VV Farming.`)}
                        className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <MessageCircle size={14} /> WA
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
      </section>

      {/* Farm Schedule */}
      <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{t.myFarmSchedule}</h2>
          <button
            type="button"
            onClick={() => setIsAddingTask(true)}
            className="min-h-[44px] px-3.5 rounded-xl bg-primary text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus size={15} /> {t.addTask}
          </button>
        </div>

        <div className="space-y-2">
          {filteredTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => toggleTask(task.id)}
              className="w-full min-h-[52px] p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="min-w-0">
                <p className={`text-xs font-bold truncate ${task.completed ? "line-through text-stone-400" : "text-stone-900 dark:text-stone-100"}`}>
                  {task.title}
                </p>
                <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
                  {task.date} {task.note ? `· ${task.note}` : ""}
                </p>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${task.completed ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300" : "bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"}`}>
                {task.completed ? "✓" : t.today}
              </span>
            </button>
          ))}
        </div>
      </section>

      {isAddingTask && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleAddTask}
            className="w-full max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-stone-200 dark:border-stone-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{t.scheduleActivity}</h3>
              <button
                type="button"
                onClick={() => setIsAddingTask(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 dark:text-stone-400 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <input
              type="text"
              required
              value={newTask.title}
              onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              placeholder={t.activityTitle}
              className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            />
            <input
              type="date"
              required
              value={newTask.date}
              onChange={(e) => setNewTask({ ...newTask, date: e.target.value })}
              className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            />
            <input
              type="text"
              value={newTask.note}
              onChange={(e) => setNewTask({ ...newTask, note: e.target.value })}
              placeholder={t.note}
              className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            />
            <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer">
              {t.addToSchedule}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
